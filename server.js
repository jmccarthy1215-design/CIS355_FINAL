
"use strict";

// imports
const express = require("express");
const crypto = require("node:crypto");
const Database = require("better-sqlite3");

const app = express();
const PORT = 3000;

// connect db
const db = new Database("database.db");

// sessions in memory
const sessions = new Map();

// make tables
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

// get cookie
function getToken(req) {
    return (req.headers.cookie || "").match(/(?:^|; )session=([^;]+)/)?.[1];
}

// user without password
function publicUser(user) {
    return {
        userID: user.userID,
        username: user.username,
        school: user.school
    };
}

// make session cookie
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

// must be logged in
function requireLogin(req, res, next) {
    const id = sessions.get(getToken(req));

    if (!id)
        return res.status(401).json({ error: "Please log in" });

    req.userID = id;
    next();
}

// signup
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

// login
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ?").get(username, password);

    if (!user)
        return res.status(401).json({ error: "Incorrect username or password" });

    login(req, res, user);
});

// logout
app.post("/api/logout", (req, res) => {
    sessions.delete(getToken(req));
    res.clearCookie("session");
    res.json({ message: "Logged out" });
});

// logged in only below
app.use("/api", requireLogin);

// get me
app.get("/api/me", (req, res) => {
    const user = db.prepare("SELECT * FROM users WHERE userID = ?").get(req.userID);
    res.json(publicUser(user));
});

// get posts, sort, filter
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

// new post
app.post("/api/posts", (req, res) => {
    const { postText, area, latitude, longitude } = req.body;

    if (typeof postText !== "string" || !postText.trim() || !area)
        return res.status(400).json({ error: "Enter a post and location" });

    db.prepare("INSERT INTO posts (userID, postText, area, latitude, longitude, dateCreated) VALUES (?, ?, ?, ?, ?, ?)").run(
        req.userID, postText.trim(), area, latitude, longitude, new Date().toISOString()
    );

    res.json({ message: "Post created" });
});

// get one post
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

// edit post, owner only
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

// delete post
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

// get replies
app.get("/api/posts/:id/replies", (req, res) => {
    const results = db.prepare(`
        SELECT replies.*, users.username
        FROM replies
        JOIN users ON replies.userID = users.userID
        WHERE replies.postID = ?
    `).all(Number(req.params.id));

    res.json(results);
});

// add reply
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

// vote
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

// profile stuff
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

// go to login
app.get("/", (req, res) => {
    res.redirect("/pages/login.html");
});

// errors
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: "Server error" });
});

// start
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
