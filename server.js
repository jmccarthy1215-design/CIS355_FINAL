"use strict";

// import express and sqlite
const express = require("express");
const Database = require("better-sqlite3");

// create the express app and set the port
const app = express();
const PORT = 3000;

// allow the server to read JSON from requests and serve files from this folder
app.use(express.json());
app.use(express.static(__dirname));

// connect to the database file (creates it if it doesnt exist)
const db = new Database("database.db");

// create the 4 tables if they dont already exist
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

// creates a new user account if the username isnt already taken
app.post("/api/signup", (req, res) => {
    const { username, password, school } = req.body;

    const existing = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    if (existing) {
        return res.status(400).json({ error: "Username already taken" });
    }

    db.prepare("INSERT INTO users (username, password, school) VALUES (?, ?, ?)").run(username, password, school);
    res.json({ message: "Account created" });
});

// checks username and password against the database and returns the user if correct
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

// returns all posts from newest to oldest with the username attached
app.get("/api/posts", (req, res) => {
    const posts = db.prepare("SELECT posts.*, users.username FROM posts JOIN users ON posts.userID = users.userID ORDER BY posts.dateCreated DESC").all();
    res.json(posts);
});

// redirects the root url to the login page
app.get("/", (req, res) => {
    res.redirect("/pages/login.html");
});

// starts the server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
