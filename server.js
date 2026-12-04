
"use strict";

const express = require("express");
const crypto = require("node:crypto");

const app = express();
const PORT = 3000;

// Temporary storage
const users = [];
const posts = [];
const replies = [];
const votes = [];
const sessions = new Map();

let nextUserID = 1;
let nextPostID = 1;
let nextReplyID = 1;

app.use(express.json());
app.use("/pages", express.static(__dirname + "/pages"));
app.get("/script.js", (req, res) => res.sendFile(__dirname + "/script.js"));

// Basic login sessions
function getToken(req) {
    return (req.headers.cookie || "").match(/(?:^|; )session=([^;]+)/)?.[1];
}

function publicUser(user) {
    return {
        userID: user.userID,
        username: user.username,
        school: user.school
    };
}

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

function requireLogin(req, res, next) {
    const id = sessions.get(getToken(req));

    if (!id)
        return res.status(401).json({ error: "Please log in" });

    req.userID = id;
    next();
}

// Calculate the total votes on a post
function getVoteCount(postID) {
    return votes
        .filter(v => v.postID === postID)
        .reduce((total, v) => total + v.voteValue, 0);
}

// Add user information and vote totals to a post
function formatPost(post) {
    const user = users.find(u => u.userID === post.userID);

    return {
        ...post,
        username: user.username,
        school: user.school,
        voteCount: getVoteCount(post.postID)
    };
}

// Create an account
app.post("/api/signup", (req, res) => {
    const { username, password, school } = req.body;

    if (!username || !password || !school)
        return res.status(400).json({ error: "Complete all fields" });

    if (users.some(u => u.username === username))
        return res.status(400).json({ error: "Username already taken" });

    const user = {
        userID: nextUserID++,
        username,
        password,
        school
    };

    users.push(user);
    login(req, res, user);
});

// Log in
app.post("/api/login", (req, res) => {
    const { username, password } = req.body;

    const user = users.find(u =>
        u.username === username && u.password === password
    );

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
    const user = users.find(u => u.userID === req.userID);
    res.json(publicUser(user));
});

// Get and sort posts
app.get("/api/posts", (req, res) => {
    let results = posts.map(formatPost).reverse();

    if (req.query.sort === "top")
        results.sort((a, b) => b.voteCount - a.voteCount);

    if (req.query.sort === "school") {
        const user = users.find(u => u.userID === req.userID);
        results = results.filter(p =>
            p.school.toLowerCase() === user.school.toLowerCase()
        );
    }

    if (req.query.area)
        results = results.filter(p => p.area === req.query.area);

    res.json(results);
});

// Create a post
app.post("/api/posts", (req, res) => {
    const { postText, area, latitude, longitude } = req.body;

    if (typeof postText !== "string" || !postText.trim() || !area)
        return res.status(400).json({ error: "Enter a post and location" });

    posts.push({
        postID: nextPostID++,
        userID: req.userID,
        postText: postText.trim(),
        area,
        latitude,
        longitude,
        dateCreated: new Date().toISOString()
    });

    res.json({ message: "Post created" });
});

// Get an individual post
app.get("/api/posts/:id", (req, res) => {
    const post = posts.find(p => p.postID === Number(req.params.id));

    if (!post)
        return res.status(404).json({ error: "Post not found" });

    res.json(formatPost(post));
});

// Edit a post
app.put("/api/posts/:id", (req, res) => {
    const { postText } = req.body;

    if (typeof postText !== "string" || !postText.trim())
        return res.status(400).json({ error: "Post cannot be empty" });

    const post = posts.find(p =>
        p.postID === Number(req.params.id) && p.userID === req.userID
    );

    if (!post)
        return res.status(403).json({ error: "You cannot edit this post" });

    post.postText = postText.trim();

    res.json({ message: "Post updated" });
});

// Delete a post
app.delete("/api/posts/:id", (req, res) => {
    const id = Number(req.params.id);

    const index = posts.findIndex(p =>
        p.postID === id && p.userID === req.userID
    );

    if (index === -1)
        return res.status(403).json({ error: "You cannot delete this post" });

    posts.splice(index, 1);

    for (let i = replies.length - 1; i >= 0; i--) {
        if (replies[i].postID === id)
            replies.splice(i, 1);
    }

    for (let i = votes.length - 1; i >= 0; i--) {
        if (votes[i].postID === id)
            votes.splice(i, 1);
    }

    res.json({ message: "Post deleted" });
});

// Get replies
app.get("/api/posts/:id/replies", (req, res) => {
    const results = replies
        .filter(r => r.postID === Number(req.params.id))
        .map(r => ({
            ...r,
            username: users.find(u => u.userID === r.userID).username
        }));

    res.json(results);
});

// Add a reply
app.post("/api/posts/:id/replies", (req, res) => {
    const { replyText } = req.body;
    const id = Number(req.params.id);

    if (typeof replyText !== "string" || !replyText.trim())
        return res.status(400).json({ error: "Reply cannot be empty" });

    if (!posts.some(p => p.postID === id))
        return res.status(404).json({ error: "Post not found" });

    replies.push({
        replyID: nextReplyID++,
        postID: id,
        userID: req.userID,
        replyText: replyText.trim(),
        dateCreated: new Date().toISOString()
    });

    res.json({ message: "Reply added" });
});

// Upvote or downvote
app.post("/api/posts/:id/vote", (req, res) => {
    const { voteValue } = req.body;
    const id = Number(req.params.id);

    if (![1, -1].includes(voteValue))
        return res.status(400).json({ error: "Invalid vote" });

    if (!posts.some(p => p.postID === id))
        return res.status(404).json({ error: "Post not found" });

    const existing = votes.find(v =>
        v.userID === req.userID && v.postID === id
    );

    if (existing) {
        existing.voteValue = voteValue;
    } else {
        votes.push({
            userID: req.userID,
            postID: id,
            voteValue
        });
    }

    res.json({ voteCount: getVoteCount(id) });
});

// Get user profile
app.get("/api/profile", (req, res) => {
    const user = users.find(u => u.userID === req.userID);

    res.json({
        user: publicUser(user),
        posts: posts.filter(p => p.userID === req.userID).map(formatPost),
        replies: replies.filter(r => r.userID === req.userID)
    });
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
