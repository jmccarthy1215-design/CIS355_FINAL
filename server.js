"use strict";

const express = require("express");
const Database = require("better-sqlite3");
const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.static(__dirname));

const db = new Database("database.db");

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        userID INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT,
        password TEXT,
        school TEXT
    );

    CREATE TABLE IF NOT EXISTS posts (
        postID INTEGER PRIMARY KEY AUTOINCREMENT,
        userID INTEGER,
        postText TEXT,
        area TEXT,
        latitude REAL,
        longitude REAL,
        dateCreated TEXT
    );

    CREATE TABLE IF NOT EXISTS replies (
        replyID INTEGER PRIMARY KEY AUTOINCREMENT,
        postID INTEGER,
        userID INTEGER,
        replyText TEXT,
        dateCreated TEXT
    );

    CREATE TABLE IF NOT EXISTS votes (
        voteID INTEGER PRIMARY KEY AUTOINCREMENT,
        userID INTEGER,
        postID INTEGER,
        voteValue INTEGER
    );
`);

app.post("/api/signup", (req, res) => {
    const { username, password, school } = req.body;

    const existing = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (existing) {
        return res.status(400).json({ error: "Username already taken" });
    }

    db.prepare("INSERT INTO users (username, password, school) VALUES (?, ?, ?)").run(username, password, school);
    res.json({ message: "Account created" });
});

app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (!user) {
        return res.status(400).json({ error: "User not found" });
    }

    if (user.password !== password) {
        return res.status(400).json({ error: "Wrong password" });
    }

    res.json({ message: "Login successful", userID: user.userID, username: user.username });
});

app.get("/", (req, res) => {
    res.redirect("/pages/login.html");
});

app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
