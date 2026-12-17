const fs = require('fs');

const API_KEY = process.env.TAVILY_API_KEY;

async function syncLatestData() {
  if (!API_KEY) {
    throw new Error('Set TAVILY_API_KEY in the environment before running this script.');
  }

  console.log("Fetching latest real-time data using Tavily API...");

  try {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: API_KEY,
        query: "Who won the 2023 ICC Men's Cricket World Cup and final match details",
        search_depth: "basic",
        include_answer: true
      })
    });

    if (!response.ok) {
      throw new Error(`Tavily API responded with status ${response.status}`);
    }
    const data = await response.json();
    
    // Extract both AI summary and search result snippets
    const aiSummary = data.answer || "No direct summary provided.";
    const detailedResults = data.results ? data.results.map(r => r.content).join('\n\n') : "";

    const localKnowledgeBase = `
[CURRENT SYSTEM DATA]
Current Year: 2026
Location: Bhopal, Madhya Pradesh
Event: AI Hackathon

[LIVE API SYNCED INTEL (CRICKET 2023)]
AI Summary: ${aiSummary}

Web Snippets:
${detailedResults}
    `.trim();

    // Save it permanently to your local file
    fs.writeFileSync('knowledge.txt', localKnowledgeBase);
    console.log("SUCCESS: Latest data fetched via API and locked into knowledge.txt!");
    console.log("You can now turn off your Wi-Fi and run your offline agent for the judges.");

  } catch (error) {
    console.error("Sync failed. Check your API key or internet connection:", error);
  }
}

syncLatestData();