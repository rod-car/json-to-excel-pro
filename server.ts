import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("notes.db");
db.exec(`
  CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT,
    content TEXT,
    summary TEXT,
    tags TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/notes", (req, res) => {
    try {
      const notes = db.prepare("SELECT * FROM notes ORDER BY created_at DESC").all();
      res.json(notes);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch notes" });
    }
  });

  app.post("/api/notes", async (req, res) => {
    const { title, content } = req.body;
    
    let summary = "";
    let tags = "";

    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: `Analyze this note. Provide a concise 1-sentence summary and 3 relevant tags. Return as JSON: { "summary": "string", "tags": ["tag1", "tag2", "tag3"] }. Note Content: ${content}`,
          config: { responseMimeType: "application/json" }
        });
        
        const text = response.text?.trim() || "{}";
        const result = JSON.parse(text);
        summary = result.summary || "";
        tags = Array.isArray(result.tags) ? result.tags.join(",") : "";
      } catch (error) {
        console.error("AI Analysis Error:", error);
      }
    }

    try {
      const info = db.prepare("INSERT INTO notes (title, content, summary, tags) VALUES (?, ?, ?, ?)").run(title, content, summary, tags);
      res.json({ id: info.lastInsertRowid, title, content, summary, tags, created_at: new Date().toISOString() });
    } catch (error) {
      res.status(500).json({ error: "Failed to save note" });
    }
  });

  app.delete("/api/notes/:id", (req, res) => {
    try {
      db.prepare("DELETE FROM notes WHERE id = ?").run(req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete note" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
