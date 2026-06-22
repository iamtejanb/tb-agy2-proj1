import os
import time
import json
import logging
from xml.etree import ElementTree
import requests
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

# Configure logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "releases_cache.json"
CACHE_DURATION_SEC = 3600  # 1 hour caching

def parse_entry_content(html_content):
    """
    Parses the HTML content of a release note entry.
    Splits the content into sub-items based on <h3> headers, which represent categories
    (e.g., Feature, Announcement, Breaking, Change, Issue, Deprecation).
    """
    if not html_content:
        return []
    
    soup = BeautifulSoup(html_content, "html.parser")
    items = []
    
    current_category = "General"
    current_html_parts = []
    
    # Iterate through all children of the parsed content
    for element in soup.contents:
        if element.name == "h3":
            # If we already have accumulated content for a previous category, save it
            if current_html_parts:
                items.append({
                    "category": current_category,
                    "html": "".join(str(e) for e in current_html_parts).strip()
                })
                current_html_parts = []
            
            # Start a new category
            current_category = element.get_text().strip()
        else:
            # Accumulate content (skipping empty strings or newlines)
            if str(element).strip():
                current_html_parts.append(element)
                
    # Don't forget the last accumulated category
    if current_html_parts:
        items.append({
            "category": current_category,
            "html": "".join(str(e) for e in current_html_parts).strip()
        })
        
    # If no <h3> was found but we have some content, put it under "General"
    if not items and html_content.strip():
        items.append({
            "category": "General",
            "html": html_content.strip()
        })
        
    return items

def fetch_and_parse_feed():
    """
    Fetches the BigQuery release notes XML feed, parses it,
    and structures it into a clean JSON-serializable list of releases.
    """
    logger.info(f"Fetching release notes feed from: {FEED_URL}")
    response = requests.get(FEED_URL, timeout=15)
    response.raise_for_status()
    
    # Parse Atom XML
    # Atom feeds use namespaces, so we register the namespace or handle tags carefully.
    xml_data = response.content
    root = ElementTree.fromstring(xml_data)
    
    # The default namespace for Atom is usually http://www.w3.org/2005/Atom
    namespace = {'ns': 'http://www.w3.org/2005/Atom'}
    
    releases = []
    
    for entry in root.findall('ns:entry', namespace):
        title_el = entry.find('ns:title', namespace)
        id_el = entry.find('ns:id', namespace)
        updated_el = entry.find('ns:updated', namespace)
        link_el = entry.find('ns:link', namespace)
        content_el = entry.find('ns:content', namespace)
        
        date_str = title_el.text if title_el is not None else "Unknown Date"
        updated_str = updated_el.text if updated_el is not None else ""
        link_href = link_el.attrib.get('href', '') if link_el is not None else ""
        raw_html = content_el.text if content_el is not None else ""
        
        # Parse the structured release items
        parsed_items = parse_entry_content(raw_html)
        
        releases.append({
            "date": date_str,
            "updated": updated_str,
            "link": link_href,
            "items": parsed_items
        })
        
    return releases

def get_cached_releases(force_refresh=False):
    """
    Gets releases either from the local cache file or fetches them fresh.
    """
    now = time.time()
    cache_exists = os.path.exists(CACHE_FILE)
    
    if cache_exists and not force_refresh:
        file_mod_time = os.path.getmtime(CACHE_FILE)
        if now - file_mod_time < CACHE_DURATION_SEC:
            logger.info("Serving from fresh local cache.")
            try:
                with open(CACHE_FILE, "r", encoding="utf-8") as f:
                    return json.load(f), True
            except Exception as e:
                logger.error(f"Error reading cache: {e}. Re-fetching.")
    
    # Cache is expired, doesn't exist, or force refresh is True
    try:
        releases = fetch_and_parse_feed()
        # Save to cache
        with open(CACHE_FILE, "w", encoding="utf-8") as f:
            json.dump(releases, f, indent=2, ensure_ascii=False)
        logger.info("Successfully updated cache.")
        return releases, False
    except Exception as e:
        logger.error(f"Error fetching feed: {e}")
        # If fetch fails, try to fall back to stale cache if it exists
        if cache_exists:
            logger.info("Fallback: Serving from stale local cache.")
            try:
                with open(CACHE_FILE, "r", encoding="utf-8") as f:
                    return json.load(f), True
            except Exception as read_err:
                logger.critical(f"Stale cache read failed: {read_err}")
        
        # If no cache exists and fetch fails, raise the exception
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def api_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        releases, is_cached = get_cached_releases(force_refresh=force_refresh)
        return jsonify({
            "status": "success",
            "cached": is_cached,
            "data": releases
        })
    except Exception as e:
        logger.exception("Failed to retrieve releases")
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    # Start on port 5000 by default
    app.run(host='127.0.0.1', port=5000, debug=True)
