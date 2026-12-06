"use strict";

const $ = id => document.getElementById(id);
let userArea = sessionStorage.getItem("userArea") || "Erie, Pennsylvania";
let userLat = Number(sessionStorage.getItem("userLat")) || 42.1;
let userLon = Number(sessionStorage.getItem("userLon")) || -80.1;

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
            if (message) showMessage(message, error.message, false);
            else alert(error.message);
        } finally {
            btn.disabled = false;
        }
    };
}

// Show a green success or red error message
function showMessage(el, text, ok) {
    el.textContent = text;
    el.className = `mt-3 text-sm ${ok ? "text-green-600" : "text-red-500"}`;
}

// Signup and login
function authenticate(route) {
    return async () => {
        if (!$("username").value.trim() || !$("password").value)
            throw new Error("Enter a username and password");
        if (route === "signup" && !$("school").value.trim())
            throw new Error("Enter your school to sign up");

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

// Look up a location with the Nominatim API and return its details
async function getLocation(lat, lon) {
    const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`
    );

    if (!res.ok) throw new Error("Location service unavailable");

    const data = await res.json();
    const address = data.address || {};
    const city = address.city || address.town || address.village || address.hamlet || "Erie";

    return {
        area: `${city}, ${address.state || "Pennsylvania"}`,
        fullName: data.display_name
    };
}

// Saves the chosen location so posts and the "My Area" filter use it
function setArea(area, lat, lon) {
    userArea = area;
    userLat = lat;
    userLon = lon;
    sessionStorage.setItem("userArea", area);
    sessionStorage.setItem("userLat", lat);
    sessionStorage.setItem("userLon", lon);
}

// Create a post card
function postCard(container, post) {
    const card = add(container, "div", "", "border rounded-xl p-4 shadow-sm");

    add(card, "p", post.username, "font-semibold");
    add(card, "p", `${post.area} - ${post.school}`, "text-sm text-gray-500");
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

    $("locationDisplay").textContent = `Your area: ${userArea}`;

    await loadPosts();
}

// Explore page, click a location to look it up with Nominatim
function setupExplore() {
    const places = [
        ["Downtown Erie", 42.1292, -80.0851],
        ["Gannon University", 42.1275, -80.0870],
        ["Penn State Behrend", 42.1198, -79.9817],
        ["Mercyhurst University", 42.1061, -80.0505],
        ["Presque Isle State Park", 42.1593, -80.1023],
        ["Millcreek Mall", 42.0723, -80.0988],
        ["Edinboro University", 41.8742, -80.1220],
        ["North East, PA", 42.2156, -79.8342]
    ];

    for (const [name, lat, lon] of places) {
        const btn = add($("locationList"), "button", name,
            "border border-black rounded-lg bg-indigo-400 px-4 py-2 hover:bg-indigo-500 hover:font-semibold");

        action(btn, async () => {
            showMessage($("exploreMessage"), "Looking up location...", true);
            const place = await getLocation(lat, lon);
            const posts = await api(`/api/posts?area=${encodeURIComponent(place.area)}`);
            const details = $("locationDetails");

            details.textContent = "";
            details.classList.remove("hidden");
            add(details, "h2", name, "text-2xl font-semibold");
            add(details, "p", place.fullName, "text-gray-700 mt-1");
            add(details, "p", `Area: ${place.area}`, "mt-2");
            add(details, "p", `Posts in this area: ${posts.length}`, "mt-2 font-medium");

            const useBtn = add(details, "button", "Set as my area",
                "border border-black mt-4 rounded-lg bg-indigo-400 px-6 py-2 hover:bg-indigo-500 hover:font-semibold");
            action(useBtn, async () => {
                setArea(place.area, lat, lon);
                showMessage($("exploreMessage"), `Your area is now ${place.area}`, true);
            }, $("exploreMessage"));

            $("exploreMessage").textContent = "";
        }, $("exploreMessage"));
    }
}

// Create and edit post page (editing when the url has ?postID=)
async function setupCreate() {
    const id = new URLSearchParams(window.location.search).get("postID");

    if (id) {
        const post = await api(`/api/posts/${encodeURIComponent(id)}`);
        $("formTitle").textContent = "Edit Post";
        $("submitPostBtn").textContent = "Save Changes";
        $("postText").value = post.postText;
    }

    action($("submitPostBtn"), async () => {
        if (!$("postText").value.trim())
            throw new Error("Post cannot be empty");

        if (id) {
            await api(`/api/posts/${encodeURIComponent(id)}`, "PUT", { postText: $("postText").value });
            showMessage($("postMessage"), "Post updated! Going back to your profile...", true);
            setTimeout(() => window.location.href = "profile.html", 1000);
        } else {
            await api("/api/posts", "POST", {
                postText: $("postText").value,
                area: userArea,
                latitude: userLat,
                longitude: userLon
            });
            showMessage($("postMessage"), "Post created! Going to the home page...", true);
            setTimeout(() => window.location.href = "home.html", 1000);
        }
    }, $("postMessage"));
}

// Individual post page
async function setupDetails() {
    const id = new URLSearchParams(window.location.search).get("postID");
    const route = `/api/posts/${encodeURIComponent(id)}`;
    const post = await api(route);

    $("postText").textContent = post.postText;
    $("postMeta").textContent = `${post.username} - ${post.area} - ${post.school}`;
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
        if (!$("replyText").value.trim())
            throw new Error("Reply cannot be empty");

        await api(`${route}/replies`, "POST", {
            replyText: $("replyText").value
        });

        $("replyText").value = "";
        showMessage($("replyMessage"), "Reply added", true);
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

        const edit = add(card, "a", "Edit", "border rounded px-3 py-1 m-2 inline-block");
        edit.href = `create.html?postID=${post.postID}`;
        const remove = add(card, "button", "Delete", "border rounded px-3 py-1 text-red-500");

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
    if ($("submitPostBtn")) await setupCreate();
    if ($("locationList")) setupExplore();
    if ($("postContainer")) await setupDetails();
    if ($("profileUsername")) await setupProfile();
}

start().catch(error => alert(error.message));