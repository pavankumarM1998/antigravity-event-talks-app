// App State
let releaseNotes = [];
let activeFilter = 'all';
let searchQuery = '';

// DOM Elements
const feedContainer = document.getElementById('feed-container');
const statusContainer = document.getElementById('status-container');
const refreshBtn = document.getElementById('refresh-btn');
const refreshIcon = document.getElementById('refresh-icon');
const searchInput = document.getElementById('search-input');
const clearSearchBtn = document.getElementById('clear-search');
const filterPills = document.querySelectorAll('.filter-pill');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
  setupEventListeners();
  loadFeed();
});

// Event Listeners
function setupEventListeners() {
  // Refresh Button Click
  refreshBtn.addEventListener('click', () => {
    refreshFeed();
  });

  // Search Input change
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.toLowerCase().trim();
    
    // Show/hide clear search button
    if (searchQuery.length > 0) {
      clearSearchBtn.style.display = 'flex';
    } else {
      clearSearchBtn.style.display = 'none';
    }
    
    renderFeed();
  });

  // Clear Search Click
  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    searchQuery = '';
    clearSearchBtn.style.display = 'none';
    searchInput.focus();
    renderFeed();
  });

  // Category Filter Pill Clicks
  filterPills.forEach(pill => {
    pill.addEventListener('click', (e) => {
      // Remove active from all
      filterPills.forEach(p => p.classList.remove('active'));
      
      // Add active to current
      const currentPill = e.currentTarget;
      currentPill.classList.add('active');
      
      activeFilter = currentPill.getAttribute('data-category');
      renderFeed();
    });
  });
}

// Fetch Notes from API
async function loadFeed() {
  showLoader(true);
  try {
    const response = await fetch('/api/notes');
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    if (data.status === 'success') {
      releaseNotes = data.notes;
      renderFeed();
    } else {
      showErrorState(data.message || 'Failed to fetch release notes.');
    }
  } catch (error) {
    console.error('Error fetching release notes:', error);
    showErrorState('Failed to connect to the server. Please ensure the backend is running.');
  } finally {
    showLoader(false);
  }
}

// Force Refresh API (Clears cache)
async function refreshFeed() {
  // Start spin animation on header icon
  refreshIcon.classList.add('spinning');
  refreshBtn.disabled = true;
  showLoader(true);
  
  try {
    const response = await fetch('/api/refresh', { method: 'POST' });
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    if (data.status === 'success') {
      releaseNotes = data.notes;
      renderFeed();
    } else {
      alert(`Refresh Error: ${data.message}`);
    }
  } catch (error) {
    console.error('Error refreshing release notes:', error);
    alert('Failed to refresh feed from server.');
  } finally {
    refreshIcon.classList.remove('spinning');
    refreshBtn.disabled = false;
    showLoader(false);
  }
}

// Render feed list based on filters and search
function renderFeed() {
  feedContainer.innerHTML = '';
  
  if (releaseNotes.length === 0) {
    showEmptyState('No release notes available.', 'database');
    return;
  }

  let totalVisibleUpdates = 0;

  releaseNotes.forEach(entry => {
    // Filter updates inside the entry
    const filteredUpdates = entry.updates.filter(update => {
      // 1. Category Filter Match
      let categoryMatch = false;
      const catLower = update.category.toLowerCase();
      
      if (activeFilter === 'all') {
        categoryMatch = true;
      } else if (activeFilter === 'feature' && catLower.includes('feature')) {
        categoryMatch = true;
      } else if (activeFilter === 'change' && catLower.includes('change')) {
        categoryMatch = true;
      } else if (activeFilter === 'issue' && (catLower.includes('issue') || catLower.includes('breaking'))) {
        categoryMatch = true;
      } else if (activeFilter === 'announcement' && catLower.includes('announcement')) {
        categoryMatch = true;
      }

      // 2. Search Query Match
      let searchMatch = true;
      if (searchQuery.length > 0) {
        const textContent = (update.category + ' ' + update.content).toLowerCase();
        searchMatch = textContent.includes(searchQuery);
      }

      return categoryMatch && searchMatch;
    });

    if (filteredUpdates.length > 0) {
      totalVisibleUpdates += filteredUpdates.length;
      
      // Render Date Card containing updates
      const card = document.createElement('article');
      card.className = 'note-group-card';
      
      let updatesHtml = '';
      filteredUpdates.forEach(update => {
        const badgeClass = getBadgeClass(update.category);
        const tweetText = encodeURIComponent(buildTweetText(entry.date, update));
        const tweetUrl = `https://twitter.com/intent/tweet?text=${tweetText}&url=${encodeURIComponent(entry.link)}`;

        updatesHtml += `
          <div class="update-item">
            <div class="update-meta">
              <span class="badge ${badgeClass}">${update.category}</span>
            </div>
            <div class="update-body">
              ${update.content}
            </div>
            <div class="update-actions">
              <a href="${tweetUrl}" target="_blank" rel="noopener noreferrer" class="btn-tweet" title="Share on Twitter / X">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style="display:inline-block;vertical-align:middle;">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Tweet</span>
              </a>
            </div>
          </div>
        `;
      });

      card.innerHTML = `
        <div class="card-header">
          <div class="card-date">
            <span class="material-symbols-outlined card-date-icon">calendar_today</span>
            <span>${entry.date}</span>
          </div>
          <a href="${entry.link}" target="_blank" rel="noopener noreferrer" class="card-link" title="Open official release notes page">
            <span>Official Link</span>
            <span class="material-symbols-outlined" style="font-size:1rem;">open_in_new</span>
          </a>
        </div>
        <div class="card-updates-list">
          ${updatesHtml}
        </div>
      `;
      feedContainer.appendChild(card);
    }
  });

  if (totalVisibleUpdates === 0) {
    showEmptyState('No updates match your search queries or category filters.', 'search_off');
  }
}

// Helpers
function getBadgeClass(category) {
  const cat = category.toLowerCase();
  if (cat.includes('feature')) return 'feature';
  if (cat.includes('change')) return 'change';
  if (cat.includes('issue') || cat.includes('breaking')) return 'issue';
  if (cat.includes('announcement')) return 'announcement';
  return 'general';
}

// Strip HTML tags helper
function stripHtml(html) {
  const tmp = document.createElement('DIV');
  tmp.innerHTML = html;
  return tmp.textContent || tmp.innerText || '';
}

// Format the Tweet text safely under limits
function buildTweetText(date, update) {
  // Strip tags and clean text
  let plainText = stripHtml(update.content).trim();
  // Replace multiple spaces/newlines
  plainText = plainText.replace(/\s+/g, ' ');
  
  // Format prefix
  const prefix = `[BigQuery] ${update.category} (${date}): `;
  const suffix = ` #GCP #BigQuery`;
  
  // Available characters for description (standard limits: 280 chars total)
  // Let's budget 200 chars for text + prefix/suffix + URL (automatically counts as ~23 characters)
  const maxBodyLength = 280 - prefix.length - suffix.length - 25; // 25 padding for X link wrapper
  
  if (plainText.length > maxBodyLength) {
    plainText = plainText.substring(0, maxBodyLength - 3) + '...';
  }
  
  return `${prefix}${plainText}${suffix}`;
}

function showLoader(show) {
  statusContainer.style.display = show ? 'flex' : 'none';
}

function showEmptyState(message, icon) {
  feedContainer.innerHTML = `
    <div class="empty-state">
      <span class="material-symbols-outlined empty-state-icon">${icon}</span>
      <h3>No Updates Found</h3>
      <p>${message}</p>
    </div>
  `;
}

function showErrorState(message) {
  feedContainer.innerHTML = `
    <div class="empty-state" style="border-color: var(--cat-issue);">
      <span class="material-symbols-outlined empty-state-icon" style="color: var(--cat-issue);">error</span>
      <h3 style="color: var(--text-primary);">An Error Occurred</h3>
      <p>${message}</p>
      <button class="btn btn-primary" style="margin-top: 16px;" onclick="loadFeed()">Try Again</button>
    </div>
  `;
}
