
"use strict";

// import express, sqlite, and crypto for session tokens
const express = require("express");
const crypto = require("node:crypto");
const Database = require("better-sqlite3");

const app = express();
const PORT = 3000;

// connect to the database file (creates it if it doesnt exist)
const db = new Database("database.db");

// sessions stay in memory, thats fine since they reset on restart anyway
const sessions = new Map();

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

app.use(express.json());
app.use("/pages", express.static(__dirname + "/pages"));
app.get("/script.js", (req, res) => res.sendFile(__dirname + "/script.js"));

// reads the session cookie from the request
function getToken(req) {
    return (req.headers.cookie || "").match(/(?:^|; )session=([^;]+)/)?.[1];
}

// returns only the safe fields from a user object (no password)
function publicUser(user) {
    return {
        userID: user.userID,
        username: user.username,
        school: user.school
    };
}

// creates a session token and sets it as a cookie
function login(req, res, user) {
    sessions.delete(getToken(req));

    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, user.userID);

    res.cookie("session", token, {
        httpOnly: true,
        sameSite: "strict"
    });

    res.json(publicUser(user));
}

// middleware that blocks requests if the user isnt logged in
function requireLogin(req, res, next) {
    const id = sessions.get(getToken(req));

    if (!id)
        return res.status(401).json({ error: "Please log in" });

    req.userID = id;
    next();
}

// gets the total vote score for a post from the database
function getVoteCount(postID) {
    const result = db.prepare("SELECT COALESCE(SUM(voteValue), 0) as total FROM votes WHERE postID = ?").get(postID);
    return result.total;
}

// adds username, school, and vote count to a post object
function formatPost(post) {
    const user = db.prepare("SELECT * FROM users WHERE userID = ?").get(post.userID);
    return {
        ...post,
        username: user.username,
        school: user.school,
        voteCount: getVoteCount(post.postID)
    };
}

// create an account
app.post("/api/signup", (req, res) => {
    const { username, password, school } = req.body;

    if (!username || !password || !school)
        return res.status(400).json({ error: "Complete all fields" });

    if (db.prepare("SELECT * FROM users WHERE username = ?").get(username))
        return res.status(400).json({ error: "Username already taken" });

    db.prepare("INSERT INTO users (username, password, school) VALUES (?, ?, ?)").run(username, password, school);
    const user = db.prepare("SELECT * FROM users WHERE username = ?").get(username);
    login(req, res, user);
});

// log in
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password);

    if (!user)
        return res.status(401).json({ error: "Incorrect username or password" });

    login(req, res, user);
});

// log out
app.post("/api/logout", (req, res) => {
    sessions.delete(getToken(req));
    res.clearCookie("session");
    res.json({ message: "Logged out" });
});

// all routes below this require the user to be logged in
app.use("/api", requireLogin);

// get the currently logged in user
app.get("/api/me", (req, res) => {
    const user = db.prepare("SELECT * FROM users WHERE userID = ?").get(req.userID);
    res.json(publicUser(user));
});

// get posts, with optional sorting and filtering
app.get("/api/posts", (req, res) => {
    let sql = `
        SELECT posts.*, users.username, users.school,
               COALESCE((SELECT SUM(voteValue) FROM votes WHERE votes.postID = posts.postID), 0) as voteCount
        FROM posts
        JOIN users ON posts.userID = users.userID
    `;

    const params = [];

    if (req.query.sort === "school") {
        const user = db.prepare("SELECT * FROM users WHERE userID = ?").get(req.userID);
        sql += " WHERE LOWER(users.school) = LOWER(?)";
        params.push(user.school);
    } else if (req.query.area) {
        sql += " WHERE posts.area = ?";
        params.push(req.query.area);
    }

    if (req.query.sort === "top") {
        sql += " ORDER BY voteCount DESC";
    } else {
        sql += " ORDER BY posts.dateCreated DESC";
    }

    res.json(db.prepare(sql).all(...params));
});

// create a post
app.post("/api/posts", (req, res) => {
    const { postText, area, latitude, longitude } = req.body;

    if (typeof postText !== "string" || !postText.trim() || !area)
        return res.status(400).json({ error: "Enter a post and location" });

    db.prepare("INSERT INTO posts (userID, postText, area, latitude, longitude, dateCreated) VALUES (?, ?, ?, ?, ?, ?)").run(
        req.userID, postText.trim(), area, latitude, longitude, new Date().toISOString()
    );

    res.json({ message: "Post created" });
});

// get a single post by its id
app.get("/api/posts/:id", (req, res) => {
    const post = db.prepare(`
        SELECT posts.*, users.username, users.school,
               COALESCE((SELECT SUM(voteValue) FROM votes WHERE votes.postID = posts.postID), 0) as voteCount
        FROM posts
        JOIN users ON posts.userID = users.userID
        WHERE posts.postID = ?
    `).get(Number(req.params.id));

    if (!post)
        return res.status(404).json({ error: "Post not found" });

    res.json(post);
});

// edit a post (only the owner can do this)
app.put("/api/posts/:id", (req, res) => {
    const { postText } = req.body;

    if (typeof postText !== "string" || !postText.trim())
        return res.status(400).json({ error: "Post cannot be empty" });

    const post = db.prepare("SELECT * FROM posts WHERE postID = ? AND userID = ?").get(Number(req.params.id), req.userID);

    if (!post)
        return res.status(403).json({ error: "You cannot edit this post" });

    db.prepare("UPDATE posts SET postText = ? WHERE postID = ?").run(postText.trim(), Number(req.params.id));

    res.json({ message: "Post updated" });
});

// delete a post and its replies and votes
app.delete("/api/posts/:id", (req, res) => {
    const id = Number(req.params.id);

    const post = db.prepare("SELECT * FROM posts WHERE postID = ? AND userID = ?").get(id, req.userID);

    if (!post)
        return res.status(403).json({ error: "You cannot delete this post" });

    db.prepare("DELETE FROM replies WHERE postID = ?").run(id);
    db.prepare("DELETE FROM votes WHERE postID = ?").run(id);
    db.prepare("DELETE FROM posts WHERE postID = ?").run(id);

    res.json({ message: "Post deleted" });
});

// get all replies for a post
app.get("/api/posts/:id/replies", (req, res) => {
    const results = db.prepare(`
        SELECT replies.*, users.username
        FROM replies
        JOIN users ON replies.userID = users.userID
        WHERE replies.postID = ?
    `).all(Number(req.params.id));

    res.json(results);
});

// add a reply to a post
app.post("/api/posts/:id/replies", (req, res) => {
    const { replyText } = req.body;
    const id = Number(req.params.id);

    if (typeof replyText !== "string" || !replyText.trim())
        return res.status(400).json({ error: "Reply cannot be empty" });

    if (!db.prepare("SELECT * FROM posts WHERE postID = ?").get(id))
        return res.status(404).json({ error: "Post not found" });

    db.prepare("INSERT INTO replies (postID, userID, replyText, dateCreated) VALUES (?, ?, ?, ?)").run(
        id, req.userID, replyText.trim(), new Date().toISOString()
    );

    res.json({ message: "Reply added" });
});

// upvote or downvote a post
app.post("/api/posts/:id/vote", (req, res) => {
    const { voteValue } = req.body;
    const id = Number(req.params.id);

    if (![1, -1].includes(voteValue))
        return res.status(400).json({ error: "Invalid vote" });

    if (!db.prepare("SELECT * FROM posts WHERE postID = ?").get(id))
        return res.status(404).json({ error: "Post not found" });

    const existing = db.prepare("SELECT * FROM votes WHERE userID = ? AND postID = ?").get(req.userID, id);

    if (existing) {
        db.prepare("UPDATE votes SET voteValue = ? WHERE userID = ? AND postID = ?").run(voteValue, req.userID, id);
    } else {
        db.prepare("INSERT INTO votes (userID, postID, voteValue) VALUES (?, ?, ?)").run(req.userID, id, voteValue);
    }

    const result = db.prepare("SELECT COALESCE(SUM(voteValue), 0) as total FROM votes WHERE postID = ?").get(id);
    res.json({ voteCount: result.total });
});

// get the logged in users profile, posts, and replies
app.get("/api/profile", (req, res) => {
    const user = db.prepare("SELECT * FROM users WHERE userID = ?").get(req.userID);

    const userPosts = db.prepare(`
        SELECT posts.*, users.username, users.school,
               COALESCE((SELECT SUM(voteValue) FROM votes WHERE votes.postID = posts.postID), 0) as voteCount
        FROM posts
        JOIN users ON posts.userID = users.userID
        WHERE posts.userID = ?
        ORDER BY posts.dateCreated DESC
    `).all(req.userID);

    const userReplies = db.prepare("SELECT * FROM replies WHERE userID = ?").all(req.userID);

    res.json({
        user: publicUser(user),
        posts: userPosts,
        replies: userReplies
    });
});

// redirects the root url to the login page
app.get("/", (req, res) => {
    res.redirect("/pages/login.html");
});

// handle server errors
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: "Server error" });
});

// start the server
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
