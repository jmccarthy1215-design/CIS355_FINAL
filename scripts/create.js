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

// create, edit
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

// run page stuff
async function start() {
    await api("/api/me");
    setupLogout();
    await setupCreate();
}

start().catch(error => alert(error.message));
