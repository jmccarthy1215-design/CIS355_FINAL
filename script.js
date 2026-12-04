"use strict";

const $ = id => document.getElementById(id);
let userArea = sessionStorage.getItem("userArea") || "Erie, Pennsylvania";
let userLat = 42.1;
let userLon = -80.1;

// Send requests to the backend
async function api(url, method = "GET", body) {
    const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });

    const data = await res.json();

    if (!res.ok) {
        if (res.status === 401 && !$("loginBtn"))
            window.location.href = "login.html";

        throw new Error(data.error || "Request failed");
    }

    return data;
}

// Create elements safely
function add(parent, tag, text = "", classes = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = classes;
    parent.appendChild(el);
    return el;
}

// Connect buttons to functions
function action(btn, fn, message) {
    btn.onclick = async () => {
        btn.disabled = true;
        try {
            await fn();
        } catch (error) {
            if (message) message.textContent = error.message;
            else alert(error.message);
        } finally {
            btn.disabled = false;
        }
    };
}

// Signup and login
function authenticate(route) {
    return async () => {
        await api(`/api/${route}`, "POST", {
            username: $("username").value,
            password: $("password").value,
            school: $("school").value
        });

        window.location.href = "home.html";
    };
}

if ($("signupBtn"))
    action($("signupBtn"), authenticate("signup"), $("authMessage"));

if ($("loginBtn")) {
    action($("loginBtn"), authenticate("login"), $("authMessage"));
    $("loginBtn").closest("form").onsubmit = e => {
        e.preventDefault();
        $("loginBtn").click();
    };
}

// Logout
function setupLogout() {
    let link = [...document.querySelectorAll("nav a")]
        .find(a => a.textContent === "Log Out");

    if (!link)
        link = add(add(document.querySelector("nav ul"), "li"), "a", "Log Out", "hover:underline");

    link.href = "login.html";
    link.onclick = async e => {
        e.preventDefault();
        await api("/api/logout", "POST");
        sessionStorage.clear();
        window.location.href = "login.html";
    };
}

// Location using a non-sensitive demo location and Nominatim
async function getLocation() {
    const res = await fetch(
        "https://nominatim.openstreetmap.org/reverse?lat=42.1292&lon=-80.0851&format=json"
    );

    if (!res.ok) throw new Error("Location service unavailable");

    const data = await res.json();
    const address = data.address || {};
    const city = address.city || address.town || address.village || "Erie";

    userArea = `${city}, ${address.state || "Pennsylvania"}`;
    sessionStorage.setItem("userArea", userArea);

    if ($("locationDisplay"))
        $("locationDisplay").textContent = "Demo location: " + userArea;
}

// Create a post card
function postCard(container, post) {
    const card = add(container, "div", "", "border rounded-xl p-4 shadow-sm");

    add(card, "p", post.username, "font-semibold");
    add(card, "p", `${post.area} - ${post.dateCreated}`, "text-sm text-gray-500");
    add(card, "p", post.postText, "mt-2");
    add(card, "p", `Votes: ${post.voteCount}`, "text-sm mt-2");

    const link = add(card, "a", "View Post", "underline text-indigo-700");
    link.href = `info.html?postID=${post.postID}`;

    return card;
}

// Home page
async function setupHome() {
    const container = $("postsContainer");
    const sort = document.createElement("select");
    sort.className = "border rounded-lg p-2 mb-4";
    container.before(sort);

    for (const [value, text] of [
        ["newest", "Newest"], ["top", "Top Votes"],
        ["school", "My School"], ["area", "My Area"]
    ])
        add(sort, "option", text).value = value;

    async function loadPosts() {
        const query = sort.value === "area"
            ? `area=${encodeURIComponent(userArea)}`
            : `sort=${sort.value}`;

        const posts = await api(`/api/posts?${query}`);

        container.textContent = posts.length ? "" : "No posts yet.";

        posts.forEach(post => postCard(container, post));
    }

    sort.onchange = loadPosts;

    $("locationDisplay").textContent = "Demo location: " + userArea;

    const locationBtn = add($("locationDisplay").parentElement,
        "button", "Look up demo location", "block mx-auto underline text-sm");
    action(locationBtn, async () => {
        await getLocation();
        await loadPosts();
    });

    add($("locationDisplay").parentElement, "a",
        "© OpenStreetMap contributors", "block text-center text-xs")
        .href = "https://www.openstreetmap.org/copyright";

    await loadPosts();
}

// Create post page
function setupCreate() {
    action($("submitPostBtn"), async () => {
        await api("/api/posts", "POST", {
            postText: $("postText").value,
            area: userArea,
            latitude: userLat,
            longitude: userLon
        });

        window.location.href = "home.html";
    }, $("postMessage"));
}

// Individual post page
async function setupDetails() {
    const id = new URLSearchParams(window.location.search).get("postID");
    const route = `/api/posts/${encodeURIComponent(id)}`;
    const post = await api(route);

    $("postText").textContent = post.postText;
    $("postMeta").textContent = `${post.username} - ${post.area} - ${post.dateCreated}`;
    $("voteCount").textContent = post.voteCount;

    async function loadReplies() {
        const replies = await api(`${route}/replies`);
        const container = $("repliesContainer");

        container.textContent = replies.length ? "" : "No replies yet.";

        replies.forEach(reply => {
            const card = add(container, "div", "", "border rounded-lg p-4");
            add(card, "p", reply.username, "font-semibold");
            add(card, "p", reply.replyText);
        });
    }

    // Voting buttons
    for (const [button, value] of [["upvoteBtn", 1], ["downvoteBtn", -1]]) {
        action($(button), async () => {
            const data = await api(`${route}/vote`, "POST", { voteValue: value });
            $("voteCount").textContent = data.voteCount;
        });
    }

    // Reply button
    action($("submitReplyBtn"), async () => {
        await api(`${route}/replies`, "POST", {
            replyText: $("replyText").value
        });

        $("replyText").value = "";
        $("replyMessage").textContent = "Reply added";
        await loadReplies();
    }, $("replyMessage"));

    await loadReplies();
}

// Profile page
async function setupProfile() {
    const data = await api("/api/profile");

    $("profileUsername").textContent = data.user.username;
    $("profileSchool").textContent = data.user.school;

    const posts = $("userPostsContainer");
    const replies = $("userRepliesContainer");

    posts.textContent = data.posts.length ? "" : "No posts yet.";
    replies.textContent = data.replies.length ? "" : "No replies yet.";

    data.posts.forEach(post => {
        const card = postCard(posts, post);

        const edit = add(card, "button", "Edit", "border rounded px-3 py-1 m-2");
        const remove = add(card, "button", "Delete", "border rounded px-3 py-1 text-red-500");

        action(edit, async () => {
            const postText = prompt("Edit your post:", post.postText);

            if (postText === null) return;

            await api(`/api/posts/${post.postID}`, "PUT", { postText });
            await setupProfile();
        });

        action(remove, async () => {
            if (!confirm("Delete this post?")) return;

            await api(`/api/posts/${post.postID}`, "DELETE");
            await setupProfile();
        });
    });

    data.replies.forEach(reply => {
        const card = add(replies, "div", "", "border rounded-lg p-4");
        add(card, "p", reply.replyText);
        add(card, "a", "View Post", "underline text-indigo-700")
            .href = `info.html?postID=${reply.postID}`;
    });
}

// Run the correct function for each page
async function start() {
    if ($("loginBtn")) return;

    await api("/api/me");
    setupLogout();

    if ($("postsContainer")) await setupHome();
    if ($("submitPostBtn")) setupCreate();
    if ($("postContainer")) await setupDetails();
    if ($("profileUsername")) await setupProfile();
}

start().catch(error => alert(error.message));