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

// profile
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

// run page stuff
async function start() {
    await api("/api/me");
    setupLogout();
    await setupProfile();
}

start().catch(error => alert(error.message));
