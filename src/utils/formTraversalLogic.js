import formAPI from '../services/formsApi';
import QueueWithSet from './QueueWithSet';

export const initializeFormState = () => ({
    question: null,
    error: '',
    inputName: '',
    loading: false,
    visited: new Set(),
    queue: [],
    path: [],
    selectedOptions: new Set(),
    allQuestions: new Map(),
    queueWithSet: new QueueWithSet()
});

export const loadForm = async (name, setState) => {
    try {
        setState(prev => ({ ...prev, loading: true, error: '' }));

        const decodedName = decodeURIComponent(name);

        const form = await formAPI.getForm(decodedName);
        const formData = form.data || form;
        // Handle both structure types if necessary, but assume API returns schema
        const startQuestionId = formData.startQuestionId || formData.data?.startQuestionId;

        if (!startQuestionId) {
            throw new Error('Form has no start question');
        }

        const questionRes = await formAPI.getQuestion(startQuestionId);
        const questionData = questionRes.data || questionRes;
        console.log("questionRes is ", questionRes);

        const newAllQuestions = new Map();
        // Assuming questionData is the question object
        newAllQuestions.set(questionData._id, questionData);

        setState(prev => ({
            ...prev,
            question: questionData,
            allQuestions: newAllQuestions,
            loading: false
        }));

    } catch (err) {
        console.error('Error loading form:', err);
        setState(prev => ({
            ...prev,
            error: err.response?.data?.error || err.message || 'Failed to load form',
            question: null,
            loading: false
        }));
    }
};

export const handleOptionSelect = async (optionId, question, state, setState) => {
    if (!question || !question.options) return;
    const option = question.options.find(opt => opt.optionId === optionId);
    if (!option) return;

    // Check if this combination is already in QueueWithSet
    // Using generic item push as per QueueWithSet implementation
    const queueKey = `${question._id}-${optionId}`;

    // NOTE: accessing internal .set is possible if defined in QueueWithSet, 
    // but better to use method if available. The provided QueueWithSet implementation has .set property.
    if (state.queueWithSet.set.has(queueKey)) {
        // Don't push, just silently ignore
        return;
    }

    if (option.isFormEnds) {
        const visitKey = `${question._id}-${optionId}`;
        setState(prev => ({
            ...prev,
            visited: new Set([...prev.visited, visitKey]),
            path: [...prev.path, {
                questionId: question._id,
                optionId,
                questionText: question.question,
                optionText: option.optionValue,
                timestamp: new Date().toLocaleTimeString(),
                isEnd: true
            }],
            selectedOptions: new Set(),
            question: null,
            error: `✅ Form completed! Ended at: "${option.optionValue}"`
        }));
        return;
    }

    if (question.questionType !== 'checkbox') {
        const visitKey = `${question._id}-${optionId}`;
        if (state.visited.has(visitKey)) {
            setState(prev => ({ ...prev, error: 'Already visited this option' }));
            setTimeout(() => setState(prev => ({ ...prev, error: '' })), 2000);
            return;
        }
        setState(prev => ({
            ...prev,
            visited: new Set([...prev.visited, visitKey])
        }));
    }

    setState(prev => ({
        ...prev,
        path: [...prev.path, {
            questionId: question._id,
            optionId,
            questionText: question.question,
            optionText: option.optionValue,
            timestamp: new Date().toLocaleTimeString()
        }]
    }));

    try {
        // If shared logic is active on the current question and we have it populated, use it.
        // Priority: nextIndependentQuestion > nextQuestion (at root) > API fetch
        let nextData = null;
        if (question.sameNextQuestionForAllOptions) {
            nextData = question.nextIndependentQuestion || question.nextQuestion;
        }

        if (!nextData) {
            const nextRes = await formAPI.getNextQuestion(question._id, optionId);
            nextData = nextRes.data?.data || nextRes.data || nextRes; // robust handling
        }

        if (nextData && (nextData._id || nextData.id)) {
            const nextId = nextData._id || nextData.id;
            const newAllQuestions = new Map(state.allQuestions);
            newAllQuestions.set(nextId, nextData);

            // Push to QueueWithSet
            state.queueWithSet.push(queueKey);

            const newQueue = [...state.queue, {
                questionId: question._id,
                optionId,
                nextQuestionId: nextId,
                optionText: option.optionValue,
                timestamp: new Date().toLocaleTimeString()
            }];

            setState(prev => ({
                ...prev,
                allQuestions: newAllQuestions,
                queue: newQueue,
                question: question.questionType !== 'checkbox' ? nextData : prev.question,
                error: `Added "${option.optionValue}" to queue`
            }));
            setTimeout(() => setState(prev => ({ ...prev, error: '' })), 2000);

        } else {
            // Push to QueueWithSet
            state.queueWithSet.push(queueKey);

            const newQueue = [...state.queue, {
                questionId: question._id,
                optionId,
                nextQuestionId: null,
                optionText: option.optionValue,
                isEnd: true,
                timestamp: new Date().toLocaleTimeString()
            }];

            setState(prev => ({
                ...prev,
                queue: newQueue,
                error: `"${option.optionValue}" leads to form end - added to queue`
            }));
            setTimeout(() => setState(prev => ({ ...prev, error: '' })), 2000);
        }

    } catch (err) {
        console.error('Error getting next question:', err);
        setState(prev => ({
            ...prev,
            error: err.response?.data?.error || err.message || 'Failed to get next question'
        }));
    }
};

export const processCheckboxSelections = async (selectedOptions, question, state, setState) => {
    if (selectedOptions.size === 0) {
        setState(prev => ({ ...prev, error: 'Please select at least one option' }));
        return;
    }

    const promises = Array.from(selectedOptions).map(optionId =>
        handleOptionSelect(optionId, question, state, setState)
    );

    await Promise.all(promises);
    setState(prev => ({ ...prev, selectedOptions: new Set() }));
};

export const processNextInQueue = async (state, setState) => {
    if (state.queue.length === 0) {
        setState(prev => ({ ...prev, error: 'Queue is empty' }));
        return;
    }

    // Pop from QueueWithSet to get the next key
    // Note: QueueWithSet tracks visited *pairs* to prevent cycles, but we process from the `state.queue` array which holds the actual traversal steps.
    // The provided code `state.queueWithSet.pop()` returns the key?
    // queueWithSet.pop() returns the item (string key).
    // The `state.queue` contains objects.
    // We need to keep them in sync or just use one?
    // The logic `[nextItem, ...remainingQueue] = state.queue` removes from state.queue.
    // We should also remove from QueueWithSet if it's strictly a queue, OR QueueWithSet is for *visited* check?
    // The name implies Queue behavior.
    // Let's pop from both to keep sync if intended.
    const queueKey = state.queueWithSet.pop();
    const [nextItem, ...remainingQueue] = state.queue;

    if (nextItem.isEnd) {
        setState(prev => ({
            ...prev,
            queue: remainingQueue,
            error: `✅ Form ends at: "${nextItem.optionText}"`,
            question: null
        }));
        return;
    }

    if (!nextItem.nextQuestionId) {
        setState(prev => ({
            ...prev,
            queue: remainingQueue,
            error: 'No next question available'
        }));
        return;
    }

    try {
        let nextQuestion = state.allQuestions.get(nextItem.nextQuestionId);

        if (!nextQuestion) {
            const res = await formAPI.getQuestion(nextItem.nextQuestionId);
            nextQuestion = res.data?.data || res.data;

            const newAllQuestions = new Map(state.allQuestions);
            newAllQuestions.set(nextQuestion._id, nextQuestion);
            setState(prev => ({ ...prev, allQuestions: newAllQuestions }));
        }

        setState(prev => ({
            ...prev,
            queue: remainingQueue,
            question: nextQuestion,
            path: [...prev.path, {
                questionId: nextItem.questionId,
                optionId: nextItem.optionId,
                questionText: `From queue: ${state.allQuestions.get(nextItem.questionId)?.question?.substring(0, 30)}...`,
                optionText: nextItem.optionText,
                timestamp: nextItem.timestamp,
                fromQueue: true
            }],
            error: ''
        }));

    } catch (err) {
        setState(prev => ({
            ...prev,
            error: err.message || 'Failed to process queue item'
        }));
    }
};

export const submitFormResponse = async (path) => {
    const responses = path.map(step => ({
        questionId: step.questionId,
        optionVal: step.optionText
    }));

    try {
        await formAPI.postFormResponse(responses);
        console.log('Form response submitted successfully');
    } catch (err) {
        console.error('Error submitting form response:', err);
    }
};