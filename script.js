"use strict";

// close the signup popup when the X button is clicked
const closePopup = document.getElementById("closePopup");

if (closePopup) {
    closePopup.addEventListener("click", () => {
        popupPrompt.classList.add("hidden");
    });
}

// grab the signup and login buttons
const signupBtn = document.getElementById("signupBtn");
const loginBtn = document.getElementById("loginBtn");

// when create account is clicked, send the form data to the signup route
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
                // save the logged in user to localStorage so other pages can use it
                localStorage.setItem("userID", data.userID);
                localStorage.setItem("username", data.username);
                window.location.href = "/pages/home.html";
            }
        });
    });
}

// when sign in is clicked, send the credentials to the login route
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
                // save the logged in user to localStorage so other pages can use it
                localStorage.setItem("userID", data.userID);
                localStorage.setItem("username", data.username);
                window.location.href = "/pages/home.html";
            }
        });
    });
}

// variables to store the users location
let userLat = null;
let userLon = null;
let userArea = null;

// asks the browser for the users location then sends the coordinates to Nominatim to get a readable city and state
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

                // display the location in the header if the element exists on this page
                const locationDisplay = document.getElementById("locationDisplay");
                if (locationDisplay) {
                    locationDisplay.textContent = userArea;
                }
            });
    });
}

// run getLocation on every page
getLocation();

// if the posts container exists on this page, load posts from the database
const postsContainer = document.getElementById("postsContainer");

if (postsContainer) {
    fetch("/api/posts")
        .then(res => res.json())
        .then(posts => {
            if (posts.length === 0) {
                postsContainer.innerHTML = "<p class='text-gray-500'>No posts yet.</p>";
                return;
            }
            // create a card for each post and clicking it goes to the info page for that post
            posts.forEach(post => {
                const card = document.createElement("div");
                card.className = "border border-gray-300 rounded-xl p-4 shadow-sm cursor-pointer hover:bg-gray-50";
                card.innerHTML = `
                    <p class="font-semibold">${post.username}</p>
                    <p class="text-gray-500 text-sm">${post.area} - ${post.dateCreated}</p>
                    <p class="mt-2">${post.postText}</p>
                `;
                card.addEventListener("click", () => {
                    window.location.href = `info.html?postID=${post.postID}`;
                });
                postsContainer.appendChild(card);
            });
        });
}
