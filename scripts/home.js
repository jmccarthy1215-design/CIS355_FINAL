"use strict";

const $ = id => document.getElementById(id);
let userArea = sessionStorage.getItem("userArea") || "Erie, Pennsylvania";
let userLat = Number(sessionStorage.getItem("userLat")) || 42.1;
let userLon = Number(sessionStorage.getItem("userLon")) || -80.1;

// api calls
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

// make elements
function add(parent, tag, text = "", classes = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = classes;
    parent.appendChild(el);
    return el;
}

// hook up buttons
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

// show msg
function showMessage(el, text, ok) {
    el.textContent = text;
    el.className = `mt-3 text-sm ${ok ? "text-green-600" : "text-red-500"}`;
}

// logout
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

// post card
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

// home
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

// run page stuff
async function start() {
    await api("/api/me");
    setupLogout();
    await setupHome();
}

start().catch(error => alert(error.message));
