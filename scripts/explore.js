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

// look up location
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

// save location
function setArea(area, lat, lon) {
    userArea = area;
    userLat = lat;
    userLon = lon;
    sessionStorage.setItem("userArea", area);
    sessionStorage.setItem("userLat", lat);
    sessionStorage.setItem("userLon", lon);
}

// explore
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

// run page stuff
async function start() {
    await api("/api/me");
    setupLogout();
    setupExplore();
}

start().catch(error => alert(error.message));
