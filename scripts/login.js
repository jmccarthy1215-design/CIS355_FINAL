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

// signup, login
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
