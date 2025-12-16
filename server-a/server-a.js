const express = require('express');
const sqlite3 = require("sqlite3").verbose();
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") }); // So server-a loads the .env file when starting from root folder
const app = express();

app.use(express.json());

app.use('/animals_kuvat', express.static(path.join(__dirname, 'animals_kuvat')));  // To have acces to the pictures

app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database("./animals.db"); // Creating sql file "animals.db"

// API-avain suojaus 
function apiKeyMiddleware(req, res, next) {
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
};

// For POST-ADOPTION PROCESS - Create a full HTTP request to server-b, with API key & json headers
const SERVER_B_URL = process.env.SERVER_B_URL || 'http://localhost:4000';
const API_KEY = process.env.API_KEY;

async function fetchFromServerB(endpoint, options = {}) {
  const url = `${SERVER_B_URL}${endpoint}`;
  const defaultOptions = {
    headers: {
      'x-api-key': API_KEY,
      'Content-Type': 'application/json',
      ...options.headers
    }
  };
  return fetch(url, { ...defaultOptions, ...options });
}

// Data Base init - Alusta tietokanta - SQLITE!
function initDatabase() {
  db.serialize(() => {
    db.run(`
      CREATE TABLE IF NOT EXISTS animals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nimi TEXT,
        tyyppi TEXT,
        ikä INTEGER,
        rotu TEXT,
        kuvaus  TEXT,
        kuva_URL TEXT,
        status  TEXT
      )
    `);

    db.get("SELECT COUNT(*) as count FROM animals", (err, row) => {
      if (err) {
        console.error("❌ Virhe:", err);
        return;
      }

      if (row.count === 0) {
        console.log("Lisätään testidataa...");

        const stmt = db.prepare( // stmt = statement in SQLite
          "INSERT INTO animals (nimi, tyyppi, ikä, rotu, kuvaus, kuva_URL, status) VALUES (?, ?, ?, ?, ?, ?, ?)"
        );

        const animalsToInsert = [
          ["Toivo", "koira", 2, "pomeranian", "ystävällinen, leikkisä", "http://localhost:3000/animals_kuvat/kuva_1.JPG", "adopt"],
          ["Lumi", "koira", 3, "bolognese", "ystävällinen, leikkisä", "http://localhost:3000/animals_kuvat/kuva_2.JPG", "adopt"],
          ["Pyry", "koira", 1, "beagle", "ystävällinen, leikkisä", "http://localhost:3000/animals_kuvat/kuva_3.JPG", "adopt"],
          ["Halla", "kissa", 5, "siamilainen", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_4.JPG", "adopt"],
          ["Tuisku", "kissa", 3, "persialainen", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_5.JPG", "adopt"],
          ["Bosse", "kissa", 2, "burma", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_6.JPG", "adopt"],
          ["Helgi", "kissa", 4, "bombay", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_7.JPG", "adopt"],
          ["Kiko", "kissa", 3, "bombay", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_8.JPG", "adopt"],
		      ["Loki", "koira", 2, "beagle", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_9.JPG", "adopt"],
          ["Chester", "koira", 4, "beagle", "leikkisä, unelias", "http://localhost:3000/animals_kuvat/kuva_10.JPG", "adopted"],
        ];

        animalsToInsert.forEach(animal => {
          stmt.run(...animal);
        });

        stmt.finalize(() => {
          console.log("✅ Testidataa lisätty");
        });
      }
    });

    console.log("✅ Tietokanta valmis");
  });
}   // End of Data Base init


// GET /animals
app.get("/animals", (req, res) => {
  db.all("SELECT * FROM animals WHERE status != 'adopted' ORDER BY id", (err, rows) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    console.log(rows)
    res.json(rows);
  });
});

// GET /animals/:id
app.get("/animals/:id", (req, res) => {
  db.get("SELECT * FROM animals WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: "Ei löytynyt" });
    }
    res.json(row);
  });
});

// POST /animals for adding animals

app.post("/animals", (req, res) => {
  const { nimi, tyyppi, ikä, rotu, kuvaus, kuva_URL, status } = req.body;
// Server-a inserts new animal into animals.db
  db.run(
    "INSERT INTO animals (nimi, tyyppi, ikä, rotu, kuvaus, kuva_URL, status) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [nimi, tyyppi, ikä, rotu, kuvaus, kuva_URL, status],
    function (err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }

      db.get(
        "SELECT * FROM animals WHERE id = ?",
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
});

//POST for ADOPTION PROCESS 
app.post('/animals/:id/adopt', apiKeyMiddleware, async (req, res) => {
  const animal_id = Number(req.params.id);
  const { applicant_name, email, phone, message } = req.body;

  if (!animal_id || !applicant_name || !phone ) {
    return res.status(400).json({ error: 'animal_id, applicant_name ja phone pakollisia' });
  }

  // Check "animal_id" existance in server-a: animals.db
  db.get("SELECT id FROM animals WHERE id = ?", [animal_id], (err, animal) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }

    if (!animal) {
      return res.status(404).json({
        error: `Animal with id ${animal_id} does not exist`
      });
    }

  // Server-a forwards the request to Server-b only if animal exist
  (async () => { // Using here async to use await 
      try {
        const response = await fetchFromServerB('/adoptions', {
          method: 'POST',
          body: JSON.stringify({ animal_id, applicant_name, email, phone, message })
        });

        if (!response.ok) {
          // Lähetä Server B:n virhe eteenpäin
          const errorData = await response.json();
          return res.status(response.status).json(errorData);
        }
        
        const adoption = await response.json();

        // Update animal.db "status" after adoption
        db.run("UPDATE animals SET status = 'adopted' WHERE id = ?", [animal_id], (err) => {
        if (err) {
          console.error("❌ Failed to update animal status:", err.message);
          // Adoption succeeded, so still return success
          return res.status(201).json({
            adoption,
            warning: "Adoption saved, but animal status update failed"
            });
          }

          res.status(201).json(adoption);
        }
      );
    } catch (error) {
        res.status(500).json({ error: 'Virhe', details: error.message });
      }
    } ) ();
  }
 ); 
});


// DELETE /animals/:id     --> When animal is not longer in shelter because it was adopted and taken home
app.delete("/animals/:id", (req, res) => {
  db.get("SELECT * FROM animals WHERE id = ?", [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    if (!row) {
      return res.status(404).json({ error: "Ei löytynyt" });
    }

    db.run("DELETE FROM animals WHERE id = ?", [req.params.id], (err) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      res.json({ message: "Poistettu", animal: row });
    });
  });
});


app.listen(3000, () => {
  initDatabase();
  console.log('Server A: http://localhost:3000');
});