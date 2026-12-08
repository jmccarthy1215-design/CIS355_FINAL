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

// post page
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

    // votes
    for (const [button, value] of [["upvoteBtn", 1], ["downvoteBtn", -1]]) {
        action($(button), async () => {
            const data = await api(`${route}/vote`, "POST", { voteValue: value });
            $("voteCount").textContent = data.voteCount;
        });
    }

    // reply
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

// run page stuff
async function start() {
    await api("/api/me");
    setupLogout();
    await setupDetails();
}

start().catch(error => alert(error.message));
