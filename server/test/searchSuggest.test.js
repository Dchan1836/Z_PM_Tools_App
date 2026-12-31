import assert from "node:assert/strict";
import test from "node:test";
import { suggestSearchQueries } from "../src/searchSuggest.js";
import { fresh } from "./harness.js";

test("a short search gets no model suggestions", async () => {
  const { state, steve } = fresh();
  const result = await suggestSearchQueries({
    query: "l",
    db: state,
    user: steve,
    fetchImpl: async () => {
      throw new Error("short queries should not call the model");
    },
  });
  assert.deepEqual(result.suggestions, []);
});

test("local model suggestions are read from Ollama JSON", async () => {
  const { state, steve } = fresh();
  const calls = [];
  const result = await suggestSearchQueries({
    query: "late",
    hints: ["late tasks"],
    db: state,
    user: steve,
    fetchImpl: async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(init.body) });
      return {
        ok: true,
        async json() {
          return { message: { content: JSON.stringify({ suggestions: ["late tasks at VA Albany", "late tasks associated with me"] }) } };
        },
      };
    },
  });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/api\/chat$/);
  assert.equal(calls[0].body.model, process.env.OLLAMA_MODEL || "llama3.2:latest");
  assert.equal(calls[0].body.format, "json");
  assert.deepEqual(result.suggestions, ["late tasks at VA Albany", "late tasks associated with me"]);
  assert.equal(JSON.stringify(calls).includes("openai.com"), false);
});

test("a failed local model returns no extra suggestions", async () => {
  const { state, steve } = fresh();
  const result = await suggestSearchQueries({
    query: "alb",
    db: state,
    user: steve,
    fetchImpl: async () => {
      throw new Error("offline");
    },
  });
  assert.deepEqual(result.suggestions, []);
});
