"use strict";

const closePopup = document.getElementById("closePopup");

if (closePopup) {
    closePopup.addEventListener("click", () => {
        popupPrompt.classList.add("hidden");
    });
}

const signupBtn = document.getElementById("signupBtn");
const loginBtn = document.getElementById("loginBtn");

if (signupBtn) {
    signupBtn.addEventListener("click", () => {
        const username = document.getElementById("username").value;
        const password = document.getElementById("password").value;
        const school = document.getElementById("school").value;

        fetch("/api/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password, school })
        })
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                document.getElementById("authMessage").textContent = data.error;
            } else {
                window.location.href = "/pages/home.html";
            }
        });
    });
}

if (loginBtn) {
    loginBtn.addEventListener("click", () => {
        const username = document.getElementById("username").value;
        const password = document.getElementById("password").value;

        fetch("/api/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ username, password })
        })
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                document.getElementById("authMessage").textContent = data.error;
            } else {
                window.location.href = "/pages/home.html";
            }
        });
    });
}

let userLat = null;
let userLon = null;
let userArea = null;

function getLocation() {
    navigator.geolocation.getCurrentPosition((position) => {
        userLat = position.coords.latitude;
        userLon = position.coords.longitude;

        fetch(`https://nominatim.openstreetmap.org/reverse?lat=${userLat}&lon=${userLon}&format=json`)
            .then(res => res.json())
            .then(data => {
                const city = data.address.city || data.address.town || data.address.village;
                const state = data.address.state;
                userArea = `${city}, ${state}`;
                console.log("User location:", userArea);

                const locationDisplay = document.getElementById("locationDisplay");
                if (locationDisplay) {
                    locationDisplay.textContent = userArea;
                }
            });
    });
}

getLocation();