document.addEventListener('DOMContentLoaded', () => {
    // State management
    let allReleases = [];
    let currentCategory = 'all';
    let searchQuery = '';
    let sortOrder = 'desc'; // 'desc' (Newest First) or 'asc' (Oldest First)
    let searchTimeout = null;

    // DOM Elements
    const timeline = document.getElementById('releases-timeline');
    const loader = document.getElementById('loader');
    const errorAlert = document.getElementById('error-alert');
    const errorMessage = document.getElementById('error-message');
    const noResults = document.getElementById('no-results');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search');
    const categoryChips = document.getElementById('category-chips');
    const sortOrderSelect = document.getElementById('sort-order');
    const btnRefresh = document.getElementById('btn-refresh');
    const btnRetry = document.getElementById('btn-retry');
    const btnResetFilters = document.getElementById('btn-reset-filters');
    const refreshIcon = document.getElementById('refresh-icon');
    const syncStatusText = document.querySelector('#sync-status .status-text');
    const syncStatusDot = document.querySelector('#sync-status .status-dot');

    // Dashboard Stats DOM Elements
    const statTotal = document.getElementById('stat-total-releases');
    const statFeatures = document.getElementById('stat-features');
    const statAnnouncements = document.getElementById('stat-announcements');
    const statAlerts = document.getElementById('stat-alerts');

    // Category Badges DOM Elements
    const badgeAll = document.getElementById('badge-all');
    const badgeFeature = document.getElementById('badge-feature');
    const badgeAnnouncement = document.getElementById('badge-announcement');
    const badgeBreaking = document.getElementById('badge-breaking');
    const badgeChange = document.getElementById('badge-change');
    const badgeIssue = document.getElementById('badge-issue');

    // Initialize application
    init();

    function init() {
        fetchReleases();

        // Event Listeners
        btnRefresh.addEventListener('click', () => fetchReleases(true));
        btnRetry.addEventListener('click', () => fetchReleases(false));
        btnResetFilters.addEventListener('click', resetFilters);
        sortOrderSelect.addEventListener('change', handleSortChange);
        
        // Search Input Event Listener with Debounce
        searchInput.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            toggleClearSearchButton();
            
            clearTimeout(searchTimeout);
            searchTimeout = setTimeout(() => {
                renderTimeline();
            }, 250);
        });

        clearSearchBtn.addEventListener('click', () => {
            searchInput.value = '';
            searchQuery = '';
            toggleClearSearchButton();
            renderTimeline();
        });

        // Category Chips Click Event Listener
        categoryChips.addEventListener('click', (e) => {
            const chip = e.target.closest('.chip');
            if (!chip) return;

            // Remove active class from all chips
            categoryChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            
            // Add active class to clicked chip
            chip.classList.add('active');
            
            currentCategory = chip.dataset.category;
            renderTimeline();
        });

        // Tweet Share delegation
        timeline.addEventListener('click', (e) => {
            const btn = e.target.closest('.btn-tweet');
            if (btn) {
                const card = btn.closest('.release-card');
                const group = btn.closest('.timeline-group');
                
                const date = group.querySelector('.timeline-date-title').textContent.trim();
                const category = card.dataset.category;
                const htmlContent = card.querySelector('.release-content').innerHTML;
                const link = card.dataset.link;
                
                tweetRelease(date, category, htmlContent, link);
            }
        });
    }

    function toggleClearSearchButton() {
        if (searchQuery.trim() !== '') {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
    }

    function resetFilters() {
        searchInput.value = '';
        searchQuery = '';
        currentCategory = 'all';
        sortOrderSelect.value = 'desc';
        sortOrder = 'desc';
        toggleClearSearchButton();

        // Reset chip UI
        categoryChips.querySelectorAll('.chip').forEach(c => {
            if (c.dataset.category === 'all') {
                c.classList.add('active');
            } else {
                c.classList.remove('active');
            }
        });

        renderTimeline();
    }

    function handleSortChange(e) {
        sortOrder = e.target.value;
        renderTimeline();
    }

    // Fetch releases data from backend API
    async function fetchReleases(forceRefresh = false) {
        showLoader();
        btnRefresh.disabled = true;
        refreshIcon.classList.add('fa-spin');
        
        let url = '/api/releases';
        if (forceRefresh) {
            url += '?refresh=true';
        }

        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const result = await response.json();
            if (result.status === 'success') {
                allReleases = result.data;
                updateStats(allReleases);
                renderTimeline();
                
                // Update Sync Status Text
                if (result.cached) {
                    syncStatusText.textContent = "Synced (Cached)";
                    syncStatusDot.className = "status-dot green";
                } else {
                    syncStatusText.textContent = "Synced (Live)";
                    syncStatusDot.className = "status-dot green";
                }
            } else {
                throw new Error(result.message || 'Unknown error occurred while parsing data.');
            }
        } catch (error) {
            console.error('Error fetching release notes:', error);
            showError(error.message);
        } finally {
            btnRefresh.disabled = false;
            refreshIcon.classList.remove('fa-spin');
        }
    }

    // UI helper states
    function showLoader() {
        loader.style.display = 'flex';
        timeline.style.display = 'none';
        errorAlert.style.display = 'none';
        noResults.style.display = 'none';
    }

    function showError(message) {
        loader.style.display = 'none';
        timeline.style.display = 'none';
        errorAlert.style.display = 'flex';
        noResults.style.display = 'none';
        errorMessage.textContent = message || 'Failed to fetch release notes from feed.';
        syncStatusText.textContent = "Sync Error";
        syncStatusDot.className = "status-dot red";
    }

    // Compute statistics and category counts
    function updateStats(releases) {
        let totalItems = 0;
        let featuresCount = 0;
        let announcementsCount = 0;
        let breakingCount = 0;
        let changeCount = 0;
        let issueCount = 0;

        releases.forEach(rel => {
            rel.items.forEach(item => {
                totalItems++;
                const cat = item.category.toLowerCase();
                
                if (cat.includes('feature')) {
                    featuresCount++;
                } else if (cat.includes('announcement')) {
                    announcementsCount++;
                } else if (cat.includes('breaking')) {
                    breakingCount++;
                } else if (cat.includes('change')) {
                    changeCount++;
                } else if (cat.includes('issue') || cat.includes('bug') || cat.includes('deprecation')) {
                    issueCount++;
                }
            });
        });

        // Set Stats Counter Values with animation
        animateValue(statTotal, totalItems);
        animateValue(statFeatures, featuresCount);
        animateValue(statAnnouncements, announcementsCount);
        animateValue(statAlerts, breakingCount + issueCount);

        // Update chips badges
        badgeAll.textContent = totalItems;
        badgeFeature.textContent = featuresCount;
        badgeAnnouncement.textContent = announcementsCount;
        badgeBreaking.textContent = breakingCount;
        badgeChange.textContent = changeCount;
        badgeIssue.textContent = issueCount;
    }

    // Smooth value animator for statistics
    function animateValue(obj, end, duration = 800) {
        if (!obj) return;
        let startTimestamp = null;
        const start = parseInt(obj.textContent) || 0;
        
        const step = (timestamp) => {
            if (!startTimestamp) startTimestamp = timestamp;
            const progress = Math.min((timestamp - startTimestamp) / duration, 1);
            obj.textContent = Math.floor(progress * (end - start) + start);
            if (progress < 1) {
                window.requestAnimationFrame(step);
            } else {
                obj.textContent = end;
            }
        };
        window.requestAnimationFrame(step);
    }

    // Highlighting function that ignores HTML tags and elements
    function highlightSearchTerms(htmlString, query) {
        if (!query || !query.trim()) return htmlString;
        
        const escapedQuery = query.trim().replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const regex = new RegExp(`(${escapedQuery})`, 'gi');
        
        const parser = new DOMParser();
        const doc = parser.parseFromString(htmlString, 'text/html');
        
        const walkTextNodes = (node) => {
            if (node.nodeType === Node.TEXT_NODE) {
                if (node.nodeValue.trim() && regex.test(node.nodeValue)) {
                    const span = document.createElement('span');
                    span.innerHTML = node.nodeValue.replace(regex, '<mark>$1</mark>');
                    node.parentNode.replaceChild(span, node);
                }
            } else {
                // Work backwards since replacing children modifies the child list
                for (let i = node.childNodes.length - 1; i >= 0; i--) {
                    walkTextNodes(node.childNodes[i]);
                }
            }
        };
        
        walkTextNodes(doc.body);
        return doc.body.innerHTML;
    }

    // Map release item category to color tag classes
    function getCategoryTagClass(category) {
        const cat = category.toLowerCase();
        if (cat.includes('feature')) return 'feature';
        if (cat.includes('announcement')) return 'announcement';
        if (cat.includes('breaking')) return 'breaking';
        if (cat.includes('change')) return 'change';
        if (cat.includes('issue') || cat.includes('bug') || cat.includes('deprecation')) return 'issue';
        return 'general';
    }

    // Map category to aesthetic icons
    function getCategoryIcon(category) {
        const cat = category.toLowerCase();
        if (cat.includes('feature')) return 'fa-circle-check';
        if (cat.includes('announcement')) return 'fa-bullhorn';
        if (cat.includes('breaking')) return 'fa-triangle-exclamation';
        if (cat.includes('change')) return 'fa-circle-dot';
        if (cat.includes('issue') || cat.includes('bug') || cat.includes('deprecation')) return 'fa-bug';
        return 'fa-circle-info';
    }

    // Share a specific update on Twitter (X)
    function tweetRelease(date, category, htmlContent, link) {
        // Create temporary div to extract plain text
        const temp = document.createElement('div');
        temp.innerHTML = htmlContent;
        let plainText = temp.textContent || temp.innerText || "";
        
        // Remove code tags content, list item markers, and format it nicely
        plainText = plainText.replace(/\s+/g, ' ').trim();
        
        // Prepare tweet parts
        const handle = "Google Cloud BigQuery Update:\n";
        const tag = `#BigQuery #${category} (${date})\n`;
        const prefix = `${handle}${tag}`;
        
        // Max tweet length is 280. We need to leave space for URL (approx 23 chars)
        const reservedLen = prefix.length + (link && link !== '#' ? 25 : 0);
        const maxTextLen = 280 - reservedLen;
        
        if (plainText.length > maxTextLen) {
            plainText = plainText.substring(0, maxTextLen - 3) + "...";
        }
        
        const tweetText = `${prefix}${plainText}`;
        let tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        if (link && link !== '#') {
            tweetUrl += `&url=${encodeURIComponent(link)}`;
        }
        
        window.open(tweetUrl, '_blank');
    }

    // Render Timeline of Releases
    function renderTimeline() {
        timeline.innerHTML = '';
        loader.style.display = 'none';
        errorAlert.style.display = 'none';
        noResults.style.display = 'none';
        timeline.style.display = 'block';

        if (allReleases.length === 0) {
            showError("No releases available in feed.");
            return;
        }

        // Process search and category filtering
        const filteredGroups = [];
        let totalFilteredItemsCount = 0;

        allReleases.forEach(release => {
            const matchedItems = release.items.filter(item => {
                // 1. Category Filter
                let matchesCategory = true;
                if (currentCategory !== 'all') {
                    const itemCat = item.category.toLowerCase();
                    const filterCat = currentCategory.toLowerCase();
                    matchesCategory = itemCat.includes(filterCat);
                }

                // 2. Search Filter
                let matchesSearch = true;
                if (searchQuery.trim() !== '') {
                    const q = searchQuery.toLowerCase();
                    const titleMatch = release.date.toLowerCase().includes(q);
                    const catMatch = item.category.toLowerCase().includes(q);
                    const htmlMatch = item.html.toLowerCase().includes(q);
                    matchesSearch = titleMatch || catMatch || htmlMatch;
                }

                return matchesCategory && matchesSearch;
            });

            if (matchedItems.length > 0) {
                totalFilteredItemsCount += matchedItems.length;
                filteredGroups.push({
                    ...release,
                    items: matchedItems
                });
            }
        });

        // Show empty screen if no results
        if (totalFilteredItemsCount === 0) {
            timeline.style.display = 'none';
            noResults.style.display = 'flex';
            return;
        }

        // Sorting
        filteredGroups.sort((a, b) => {
            // Sort by raw timestamp if available, fallback to simple title text sorting
            const dateA = a.updated ? new Date(a.updated) : new Date(a.date);
            const dateB = b.updated ? new Date(b.updated) : new Date(b.date);
            
            if (sortOrder === 'desc') {
                return dateB - dateA;
            } else {
                return dateA - dateB;
            }
        });

        // Generate HTML structure
        filteredGroups.forEach((group, index) => {
            const groupEl = document.createElement('div');
            groupEl.className = 'timeline-group';
            groupEl.style.opacity = '0';
            groupEl.style.transform = 'translateY(15px)';
            groupEl.style.transition = `opacity 0.4s ease ${index * 0.05}s, transform 0.4s ease ${index * 0.05}s`;

            // Date anchor hash link from original feed alternate link
            const hash = group.link ? group.link.split('#')[1] || '' : '';
            const linkHref = group.link || '#';

            let itemsHTML = '';
            group.items.forEach(item => {
                const tagClass = getCategoryTagClass(item.category);
                const iconClass = getCategoryIcon(item.category);
                const highlightedContent = highlightSearchTerms(item.html, searchQuery);
                const highlightedCategory = highlightSearchTerms(item.category, searchQuery);

                itemsHTML += `
                    <div class="release-card" data-category="${item.category}" data-link="${linkHref}">
                        <div class="release-card-header">
                            <span class="category-tag ${tagClass}">
                                <i class="fa-solid ${iconClass}"></i> ${highlightedCategory}
                            </span>
                            <button class="btn-tweet" title="Tweet this update">
                                <i class="fa-brands fa-x-twitter"></i> Tweet
                            </button>
                        </div>
                        <div class="release-content">
                            ${highlightedContent}
                        </div>
                    </div>
                `;
            });

            groupEl.innerHTML = `
                <div class="timeline-node"></div>
                <div class="timeline-date-header">
                    <h2 class="timeline-date-title">${highlightSearchTerms(group.date, searchQuery)}</h2>
                    ${hash ? `<a href="${linkHref}" target="_blank" class="timeline-date-link" title="Open official notes for this day"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>` : ''}
                </div>
                <div class="release-cards">
                    ${itemsHTML}
                </div>
            `;

            timeline.appendChild(groupEl);
            
            // Trigger animation frame for fade-in effect
            requestAnimationFrame(() => {
                groupEl.style.opacity = '1';
                groupEl.style.transform = 'translateY(0)';
            });
        });
    }
});
