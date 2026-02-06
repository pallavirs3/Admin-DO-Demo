export default class QueueWithSet {
    constructor() {
        this.queue = [];
        this.set = new Set();
    }

    _key(questionId, optionId) {
        return `${questionId}-${optionId ?? "null"}`;
    }

    push(item) {
        // Handling different item structures if needed, but based on usage:
        // If item is a string (key), just add.
        // If item is object, generate key?
        // The provided usage in formTraversalLogic seems to use push(queueKey) where queueKey is a string.
        // AND usage in FormTraverser.js imports it.
        // Wait, the Logic code provided: `state.queueWithSet.push(queueKey);`
        // The Class code provided: `push(questionId, optionId)`.
        // There is a mismatch in the provided snippets.
        // Snippet 1 (Class): `push(questionId, optionId) { const key = ... }`
        // Snippet 2 (Logic): `state.queueWithSet.push(queueKey)` implies it takes a single argument.
        // I will support both or check the class definition in snippet 2.
        // Snippet 2 has: `class QueueWithSet { constructor() { ... this.set = new Set(); } push(item) { if (!this.set.has(item)) ... } }`
        // I will use the definition from Snippet 2 (Logic file) as it seems more generic and used by the logic.

        if (!this.set.has(item)) {
            this.set.add(item);
            this.queue.push(item);
        }
    }

    pop() {
        if (this.queue.length > 0) {
            return this.queue.shift();
        }
        return null;
    }

    isEmpty() {
        return this.queue.length === 0;
    }

    size() {
        return this.queue.length;
    }

    peek() {
        return this.queue.length > 0 ? this.queue[0] : null;
    }

    clear() {
        this.queue = [];
        this.set.clear();
    }
}