const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") }); // So server-b loads the .env file when starting from root folder
const app = express();

app.use(express.json());

const db = new sqlite3.Database("./adoptions.db"); // Creating sql file "adoptions.db"

// API-avain suojaus
app.use((req, res, next) => {
  const key = req.headers["x-api-key"]
  console.log("🔑 Saapuva API-avain:", key);
  console.log("🔐 Odotettu API-avain:", process.env.API_KEY);

  if (!process.env.API_KEY) {
    console.error("❌ API_KEY puuttuu .env tiedostosta!");
    return res.status(500).json({ error: "Server misconfigured" });
  }

  if (key !== process.env.API_KEY) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  next();
});

// Alusta adoptions tietokanta - SQLITE! 
// Using UNIQUE to avoid adoptions of same animals
function initDatabase() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS adoptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        animal_id INTEGER NOT NULL UNIQUE,  
        applicant_name TEXT,
        email TEXT,
        phone TEXT,
        message TEXT,
        adopted_at TEXT
      )
    `);

    db.get("SELECT COUNT(*) as count FROM adoptions", (err, row) => {
      if (err) {
        console.error("❌ Virhe:", err);
        return;
      }

      if (row.count === 0) {
        console.log("Lisätään testidataa...");

        const stmt = db.prepare(
          "INSERT INTO adoptions (animal_id, applicant_name, email, phone, message, adopted_at) VALUES (?, ?, ?, ?, ?, ?)"
        );

        const adoptionsToInsert = [
          [10, "Tapani Halo", "tapani.halo@gmail.fi", "04534768", "Monday klo 10", "15-12-2025"],
        ];

        adoptionsToInsert.forEach(adoption => {
          stmt.run(...adoption);
        });

        stmt.finalize(() => {
          console.log("✅ Testidataa lisätty");
        });
      }
    });

    console.log("✅ Tietokanta valmis");
  });
}

// GET /adoptions
app.get("/adoptions", (req, res) => {
  db.all("SELECT * FROM adoptions ORDER BY id", (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    console.log(rows)
    res.json(rows);
  });
});

// GET /adoptions/:id
app.get("/adoptions/:id", (req, res) => {
  db.get("SELECT * FROM adoptions WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: "Ei löytynyt" });
    }
    res.json(row);
  });
});

// POST /adoptions
app.post("/adoptions", (req, res) => {
  const { animal_id, applicant_name, email, phone, message } = req.body;
  const adopted_at = new Date().toISOString();


  // Server-b inserts new adoption into adoptions.db
  db.get(
    "SELECT id FROM adoptions WHERE animal_id = ?", // Checking id "animal_id" already exist
    [animal_id],
    (err, existing) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      if (existing) {
        return res.status(409).json({
          error: "You cannot adopt the same animal again"
        });
      }

      db.run(
        "INSERT INTO adoptions (animal_id, applicant_name, email, phone, message, adopted_at) VALUES (?, ?, ?, ?, ?, ?)",
        [animal_id, applicant_name, email, phone, message, adopted_at],
        function (err) {
          if (err) {
            return res.status(500).json({ error: err.message });
          }

          db.get(
            "SELECT * FROM adoptions WHERE id = ?",
            [this.lastID], //SQLite automatically assigns an autoincrement id
            (err, row) => {
              if (err) {
                return res.status(500).json({ error: err.message });
              }
              res.status(201).json(row);
            }
          );
        }
      );
    }
  );  
});

// DELETE /adoptions/:id
app.delete("/adoptions/:id", (req, res) => {
  db.get("SELECT * FROM adoptions WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: "Ei löytynyt" });
    }

    db.run("DELETE FROM adoptions WHERE id = ?", [req.params.id], (err) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ message: "Poistettu", animal: row });
    });
  });
});

app.listen(4000, () => {
  initDatabase();
  console.log("Server B: http://localhost:4000");
});