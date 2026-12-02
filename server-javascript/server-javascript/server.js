"use strict";


const express = require("express");
const app = express();
const PORT = 4000;

app.use(express.json());

let todos = [
    { id: 1, task: "Learn HTML", completed: true },
    { id: 2, task: "Learn JavaScript", completed: true },
    { id: 3, task: "Learn Node.js", completed: true },
    { id: 4, task: "Learn Express.js", completed: false },
];

let nextId = 5;

app.get("/", (req, res) => {
    res.send("Welcome to CIS 355 Todos API");
});


app.get("/welcome", (req, res) => {
    res.send(`
        <!doctype html>
        <html lang="en">
            <head>
                <meta charset=UTF-8">
                <title>Todos</title>
            </head> 
            <body>
                <h1> Welcome to Express.js Todos</h1>
                <p> todos HTML Response</p>
            </body>
        </html>
        `)
})

app.get("/api/todos", (req, res) => {
    res.json(todos);
});


app.get("/api/todos/:id", (req, res) => {
    console.log(req.params);
    const id = Number(req.params.id);

    const todo = todos.find((item) => item.id === id);

    if (!todo) {
        return res.status(404).json({ message: "Todo not found" });
    }
    res.json(todo);
});

app.get("/api/search", (req, res) => {
    const completed = req.query.completed;

    if (completed === undefined) {
        return res.json(todos);
    }
    const isCompleted = completed === "true"
    const results = todos.filter((item) => 
        item.completed === isCompleted)

    res.json(results);
});

app.post("/api/todos", (req, res) => {
    console.log("Method", req.method);
    console.log("Body", req.body);

    //const title= req.body.title;
   // const isCompleted = req.body.isCompleted;

    const { title, isCompleted } = req.body;

    if (title.trim() === "") {
        return res.status(400).json({
             error: "A todo title is required" });
    };

    const todo = {
        id: nextId++,
        title: title.trim(),
        isCompleted: isCompleted,
    };
    todos.push(todo);

    res.status(201).json(todo);

    res.send(`Title: ${title}, Is Completed: ${isCompleted}`);


   // res.send("Received your POST request");
});

app.delete("/api/todos/:id", (req, res) => {
    const id = Number(req.params.id);
    const index = todos.findIndex((item) => item.id === id);

    if (index === -1) {
        return res.status(404).json({ error: "Todo not found" });
    }

    todos.splice(index, 1);
    res.status(204).json({ message: "Todo has been deleted" });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
})



/*
app.get("/", (req, res) => {
    console.log("Request method:", req.method);
    console.log("Request Path:", req.path);
    console.log("Request Protocol:", req.protocol);
    console.log("Request Headers:", req.headers);
    console.log("Request Original URL:", req.originalUrl);
    res.json({ message: "Hello from Express.js" });
});


app.get("/hello", (req, res) => {
  console.log("Hello from Express.js");
  res.status(200).send("Hello from Express.js");
});
*/

