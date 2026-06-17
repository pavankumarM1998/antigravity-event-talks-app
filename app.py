import re
import time
import requests
import feedparser
from flask import Flask, jsonify, send_from_directory

app = Flask(__name__, static_folder='static', static_url_path='/static')

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TIMEOUT = 600  # 10 minutes

def parse_entry_content(html_content):
    # Find all h3 titles and the content following them
    parts = re.split(r'<h3>(.*?)</h3>', html_content)
    updates = []
    
    # If no <h3> tag is found, split will result in a list of length 1 containing html_content
    if len(parts) <= 1:
        updates.append({
            "category": "Announcement",
            "content": html_content.strip()
        })
        return updates

    # The first element is content preceding the first h3 (usually whitespace)
    # The subsequent elements are paired: category name, category content
    for i in range(1, len(parts), 2):
        category = parts[i].strip()
        content = parts[i+1].strip() if i+1 < len(parts) else ""
        updates.append({
            "category": category,
            "content": content
        })
    return updates

def fetch_and_parse_feed():
    try:
        response = requests.get(FEED_URL, timeout=10)
        response.raise_for_status()
        
        feed = feedparser.parse(response.text)
        
        notes = []
        for entry in feed.entries:
            # Entry title contains the date: "June 16, 2026"
            date_str = entry.title
            entry_id = entry.id
            entry_link = entry.link
            
            # Content value
            html_content = ""
            if 'content' in entry and len(entry.content) > 0:
                html_content = entry.content[0].value
            elif 'summary' in entry:
                html_content = entry.summary
                
            updates = parse_entry_content(html_content)
            
            notes.append({
                "date": date_str,
                "id": entry_id,
                "link": entry_link,
                "updates": updates
            })
            
        return notes, None
    except Exception as e:
        return None, str(e)

@app.route('/api/notes')
def get_notes():
    current_time = time.time()
    # Check if cache is valid
    if cache["data"] is not None and (current_time - cache["last_fetched"]) < CACHE_TIMEOUT:
        return jsonify({
            "status": "success",
            "source": "cache",
            "notes": cache["data"]
        })
        
    data, error = fetch_and_parse_feed()
    if error:
        # If external call fails, return old cache if available
        if cache["data"] is not None:
            return jsonify({
                "status": "success",
                "source": "cache_fallback",
                "notes": cache["data"],
                "warning": f"Failed to refresh feed: {error}"
            })
        return jsonify({
            "status": "error",
            "message": f"Failed to fetch feed: {error}"
        }), 500
        
    cache["data"] = data
    cache["last_fetched"] = current_time
    
    return jsonify({
        "status": "success",
        "source": "live",
        "notes": data
    })

@app.route('/api/refresh', methods=['POST'])
def refresh_notes():
    data, error = fetch_and_parse_feed()
    if error:
        return jsonify({
            "status": "error",
            "message": f"Failed to refresh feed: {error}"
        }), 500
        
    cache["data"] = data
    cache["last_fetched"] = time.time()
    
    return jsonify({
        "status": "success",
        "source": "live_refresh",
        "notes": data
    })

@app.route('/')
def index():
    return send_from_directory('static', 'index.html')

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
