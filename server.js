"use strict";

const express = require("express");
const Database = require("better-sqlite3");
const crypto = require("node:crypto");

const app = express();
const PORT = 3000;
const db = new Database(__dirname + "/database.db");
const sessions = new Map();

app.use(express.json());
app.use("/pages", express.static(__dirname + "/pages"));
app.get("/script.js", (req, res) => res.sendFile(__dirname + "/script.js"));

// Create database tables
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        userID INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT, password TEXT, school TEXT
    );

    CREATE TABLE IF NOT EXISTS posts (
        postID INTEGER PRIMARY KEY AUTOINCREMENT,
        userID INTEGER, postText TEXT, area TEXT,
        latitude REAL, longitude REAL, dateCreated TEXT
    );

    CREATE TABLE IF NOT EXISTS replies (
        replyID INTEGER PRIMARY KEY AUTOINCREMENT,
        postID INTEGER, userID INTEGER,
        replyText TEXT, dateCreated TEXT
    );

    CREATE TABLE IF NOT EXISTS votes (
        voteID INTEGER PRIMARY KEY AUTOINCREMENT,
        userID INTEGER, postID INTEGER, voteValue INTEGER
    );
`);

// Basic login sessions
function getToken(req) {
    return (req.headers.cookie || "").match(/(?:^|; )session=([^;]+)/)?.[1];
}

function login(req, res, user) {
    sessions.delete(getToken(req));
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, user.userID);
    res.cookie("session", token, { httpOnly: true, sameSite: "strict" });
    res.json({ userID: user.userID, username: user.username, school: user.school });
}

function requireLogin(req, res, next) {
    const id = sessions.get(getToken(req));
    if (!id) return res.status(401).json({ error: "Please log in" });
    req.userID = id;
    next();
}

// Create an account
app.post("/api/signup", (req, res) => {
    const { username, password, school } = req.body;

    if (!username || !password || !school)
        return res.status(400).json({ error: "Complete all fields" });

    const existing = db.prepare("SELECT * FROM users WHERE username = ?").get(username);

    if (existing)
        return res.status(400).json({ error: "Username already taken" });

    const result = db.prepare(
        "INSERT INTO users (username, password, school) VALUES (?, ?, ?)"
    ).run(username, password, school);

    login(req, res, { userID: Number(result.lastInsertRowid), username, school });
});

// Log in
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;
    const user = db.prepare(
        "SELECT * FROM users WHERE username = ? AND password = ?"
    ).get(username, password);

    if (!user)
        return res.status(401).json({ error: "Incorrect username or password" });

    login(req, res, user);
});

// Log out
app.post("/api/logout", (req, res) => {
    sessions.delete(getToken(req));
    res.clearCookie("session");
    res.json({ message: "Logged out" });
});

app.use("/api", requireLogin);

// Get current user
app.get("/api/me", (req, res) => {
    res.json(db.prepare(
        "SELECT userID, username, school FROM users WHERE userID = ?"
    ).get(req.userID));
});

// Query used to retrieve posts and vote totals
const postQuery = `
    SELECT posts.postID, posts.userID, posts.postText,
    posts.area, posts.dateCreated, users.username, users.school,
    COALESCE((SELECT SUM(voteValue) FROM votes
    WHERE votes.postID = posts.postID), 0) AS voteCount
    FROM posts JOIN users ON posts.userID = users.userID
`;

// Get and sort posts
app.get("/api/posts", (req, res) => {
    let posts = db.prepare(postQuery + " ORDER BY posts.dateCreated DESC").all();

    if (req.query.sort === "top")
        posts.sort((a, b) => b.voteCount - a.voteCount);

    if (req.query.sort === "school") {
        const user = db.prepare("SELECT school FROM users WHERE userID = ?").get(req.userID);
        posts = posts.filter(p => p.school.toLowerCase() === user.school.toLowerCase());
    }

    if (req.query.area)
        posts = posts.filter(p => p.area === req.query.area);

    res.json(posts);
});

// Create a post
app.post("/api/posts", (req, res) => {
    const { postText, area, latitude, longitude } = req.body;

    if (typeof postText !== "string" || !postText.trim() || !area)
        return res.status(400).json({ error: "Enter a post and location" });

    db.prepare(`
        INSERT INTO posts (userID, postText, area, latitude, longitude, dateCreated)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.userID, postText.trim(), area, latitude, longitude, new Date().toISOString());

    res.json({ message: "Post created" });
});

// Get an individual post
app.get("/api/posts/:id", (req, res) => {
    const post = db.prepare(postQuery + " WHERE posts.postID = ?").get(req.params.id);

    if (!post)
        return res.status(404).json({ error: "Post not found" });

    res.json(post);
});

// Edit a post
app.put("/api/posts/:id", (req, res) => {
    const { postText } = req.body;

    if (typeof postText !== "string" || !postText.trim())
        return res.status(400).json({ error: "Post cannot be empty" });

    const result = db.prepare(
        "UPDATE posts SET postText = ? WHERE postID = ? AND userID = ?"
    ).run(postText.trim(), req.params.id, req.userID);

    if (!result.changes)
        return res.status(403).json({ error: "You cannot edit this post" });

    res.json({ message: "Post updated" });
});

// Delete a post
app.delete("/api/posts/:id", (req, res) => {
    const post = db.prepare(
        "SELECT * FROM posts WHERE postID = ? AND userID = ?"
    ).get(req.params.id, req.userID);

    if (!post)
        return res.status(403).json({ error: "You cannot delete this post" });

    db.transaction(() => {
        db.prepare("DELETE FROM replies WHERE postID = ?").run(post.postID);
        db.prepare("DELETE FROM votes WHERE postID = ?").run(post.postID);
        db.prepare("DELETE FROM posts WHERE postID = ?").run(post.postID);
    })();

    res.json({ message: "Post deleted" });
});

// Get replies
app.get("/api/posts/:id/replies", (req, res) => {
    const replies = db.prepare(`
        SELECT replies.*, users.username FROM replies
        JOIN users ON replies.userID = users.userID
        WHERE postID = ? ORDER BY dateCreated ASC
    `).all(req.params.id);

    res.json(replies);
});

// Add a reply
app.post("/api/posts/:id/replies", (req, res) => {
    const { replyText } = req.body;

    if (typeof replyText !== "string" || !replyText.trim())
        return res.status(400).json({ error: "Reply cannot be empty" });

    if (!db.prepare("SELECT postID FROM posts WHERE postID = ?").get(req.params.id))
        return res.status(404).json({ error: "Post not found" });

    db.prepare(`
        INSERT INTO replies (postID, userID, replyText, dateCreated)
        VALUES (?, ?, ?, ?)
    `).run(req.params.id, req.userID, replyText.trim(), new Date().toISOString());

    res.json({ message: "Reply added" });
});

// Upvote or downvote
app.post("/api/posts/:id/vote", (req, res) => {
    const { voteValue } = req.body;
    const id = req.params.id;

    if (![1, -1].includes(voteValue))
        return res.status(400).json({ error: "Invalid vote" });

    if (!db.prepare("SELECT postID FROM posts WHERE postID = ?").get(id))
        return res.status(404).json({ error: "Post not found" });

    db.transaction(() => {
        db.prepare("DELETE FROM votes WHERE userID = ? AND postID = ?")
            .run(req.userID, id);
        db.prepare("INSERT INTO votes (userID, postID, voteValue) VALUES (?, ?, ?)")
            .run(req.userID, id, voteValue);
    })();

    const result = db.prepare(
        "SELECT COALESCE(SUM(voteValue), 0) AS voteCount FROM votes WHERE postID = ?"
    ).get(id);

    res.json(result);
});

// Get user profile
app.get("/api/profile", (req, res) => {
    const user = db.prepare(
        "SELECT userID, username, school FROM users WHERE userID = ?"
    ).get(req.userID);

    const posts = db.prepare(postQuery + " WHERE posts.userID = ?").all(req.userID);
    const replies = db.prepare("SELECT * FROM replies WHERE userID = ?").all(req.userID);

    res.json({ user, posts, replies });
});

// Default page
app.get("/", (req, res) => {
    res.redirect("/pages/login.html");
});

// Handle server errors
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: "Server error" });
});

// Start the server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});