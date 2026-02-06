import React, { useState } from 'react';
import { formAPI } from '../services/formsApi';

// --- OPTION ITEM COMPONENT ---
const OptionItem = ({
    index,
    option,
    updateOption,
    removeOption,
    allQuestions,
    parentQuestionId,
    depth,
    questionType,
    addNewQuestion,
    updateNestedQuestion,
    handleRemoveNestedQuestion,
    parentSameNext // New prop
}) => {
    const [showNextQuestion, setShowNextQuestion] = useState(false);

    const handleOptionChange = (field, value) => {
        updateOption(index, { ...option, [field]: value });
    };

    const handleFormEndsToggle = () => {
        const newFormEnds = !option.isFormEnds;
        const updatedOption = {
            ...option,
            isFormEnds: newFormEnds,
            nextQuestion: newFormEnds ? null : option.nextQuestion
        };
        updateOption(index, updatedOption);
        if (newFormEnds) {
            setShowNextQuestion(false);
        }
    };

    const handleAddNextQuestion = () => {
        const newQuestion = {
            id: Date.now(),
            question: '',
            questionType: 'radio',
            sameNextQuestionForAllOptions: false,
            options: [],
            isRootQuestion: false
        };

        if (addNewQuestion) {
            addNewQuestion(newQuestion);
        }

        updateOption(index, {
            ...option,
            nextQuestion: newQuestion,
            isFormEnds: false
        });
        setShowNextQuestion(true);
    };

    const handleUpdateNestedQuestion = (questionId, updatedData) => {
        if (option.nextQuestion && option.nextQuestion.id === questionId) {
            const updatedNextQuestion = { ...option.nextQuestion, ...updatedData };
            updateOption(index, {
                ...option,
                nextQuestion: updatedNextQuestion
            });

            if (updateNestedQuestion) {
                updateNestedQuestion(questionId, updatedData);
            }
        }
    };

    const handleRemoveNextQuestion = () => {
        // If we have a global remove handler, call it for the nested question ID
        if (option.nextQuestion && option.nextQuestion.id && handleRemoveNestedQuestion) {
            handleRemoveNestedQuestion(option.nextQuestion.id);
        }

        updateOption(index, {
            ...option,
            nextQuestion: null,
            isFormEnds: false
        });
        setShowNextQuestion(false);
    };

    return (
        <div className={`border rounded p-3 ${option.isFormEnds ? 'bg-yellow-50 border-yellow-200' : 'bg-gray-50'}`}>
            <div className="flex justify-between items-start mb-2">
                <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                        <span className="text-sm font-medium text-gray-700">
                            {questionType === 'checkbox' ? `Checkbox Option ${index + 1}` : `Option ${index + 1}`}
                        </span>
                        {option.isFormEnds && (
                            <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded">
                                Ends Form
                            </span>
                        )}
                    </div>

                    <div className="mb-2">
                        <label className="block text-xs text-gray-500 mb-1">Display Text *</label>
                        <input
                            type="text"
                            value={option.optionValue || ''}
                            onChange={(e) => handleOptionChange('optionValue', e.target.value)}
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                            placeholder="Option text"
                            required
                        />
                    </div>

                    <div className="flex items-center mb-2">
                        <input
                            type="checkbox"
                            id={`formEnds-${parentQuestionId}-${index}`}
                            checked={option.isFormEnds || false}
                            onChange={handleFormEndsToggle}
                            className="h-4 w-4 text-yellow-600 focus:ring-yellow-500 border-gray-300 rounded"
                        />
                        <label htmlFor={`formEnds-${parentQuestionId}-${index}`} className="ml-2 text-xs text-gray-700">
                            This option ends the form
                        </label>
                    </div>

                    {!option.isFormEnds && !parentSameNext && (
                        <div className="mt-2">
                            {option.nextQuestion ? (
                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-medium text-gray-700">Next Question:</span>
                                        <div className="flex space-x-2">
                                            <button
                                                type="button"
                                                onClick={() => setShowNextQuestion(!showNextQuestion)}
                                                className="text-xs px-2 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
                                            >
                                                {showNextQuestion ? '▲ Collapse' : '▼ Expand'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleRemoveNextQuestion}
                                                className="text-xs px-2 py-1 bg-red-100 text-red-700 rounded hover:bg-red-200"
                                            >
                                                Remove Next Question
                                            </button>
                                        </div>
                                    </div>

                                    {!showNextQuestion && (
                                        <div className="text-xs text-gray-600 bg-blue-50 p-2 rounded">
                                            <p><strong>Question:</strong> {option.nextQuestion.question || "(No question text)"}</p>
                                            <p><strong>Type:</strong> {option.nextQuestion.questionType}</p>
                                            <p><strong>Options:</strong> {option.nextQuestion.options?.length || 0}</p>
                                        </div>
                                    )}

                                    {showNextQuestion && option.nextQuestion && (
                                        <div className="ml-4 border-l-2 border-blue-200 pl-4 mt-2">
                                            <QuestionNode
                                                key={option.nextQuestion._id || option.nextQuestion.id}
                                                question={option.nextQuestion}
                                                updateQuestion={updateNestedQuestion}
                                                removeQuestion={handleRemoveNestedQuestion}
                                                isRoot={false}
                                                allQuestions={allQuestions}
                                                depth={depth + 1}
                                            />
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={handleAddNextQuestion}
                                    className="text-xs px-3 py-1 bg-blue-100 text-blue-700 rounded hover:bg-blue-200"
                                >
                                    + Add Next Question
                                </button>
                            )}
                        </div>
                    )}
                </div>

                <button
                    type="button"
                    onClick={() => removeOption(index)}
                    className="ml-2 text-red-600 hover:text-red-800"
                    title="Remove option"
                >
                    ✕
                </button>
            </div>
        </div>
    );
};

// --- QUESTION NODE COMPONENT ---
const QuestionNode = ({
    question,
    updateQuestion,
    removeQuestion,
    isRoot,
    allQuestions,
    depth
}) => {
    const [showOptions, setShowOptions] = useState(true);

    if (!question) return null;

    const handleQuestionChange = (field, value) => {
        updateQuestion(question._id || question.id, { [field]: value });
    };

    const addOption = () => {
        const newOption = {
            optionId: `option_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            optionValue: '',
            isFormEnds: false,
            nextQuestion: null
        };
        const updatedOptions = [...(question.options || []), newOption];
        updateQuestion(question._id || question.id, { options: updatedOptions });
    };

    const handleAddSharedNextQuestion = () => {
        const newQuestion = {
            id: `q_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            question: '',
            questionType: 'radio',
            sameNextQuestionForAllOptions: false,
            options: [],
            isRootQuestion: false
        };
        updateQuestion(question._id || question.id, { commonNextQuestion: newQuestion });
    };

    const handleRemoveSharedNextQuestion = () => {
        updateQuestion(question._id || question.id, { commonNextQuestion: null });
    };

    const updateOption = (index, updatedOption) => {
        const updatedOptions = [...question.options];
        updatedOptions[index] = updatedOption;
        updateQuestion(question._id || question.id, { options: updatedOptions });
    };

    const removeOption = (index) => {
        const updatedOptions = question.options.filter((_, i) => i !== index);
        updateQuestion(question._id || question.id, { options: updatedOptions });
    };

    const handleSameNextQuestionToggle = () => {
        const newValue = !question.sameNextQuestionForAllOptions;
        updateQuestion(question._id || question.id, { sameNextQuestionForAllOptions: newValue });
    };

    return (
        <div className={`border rounded-lg p-4 ${isRoot ? 'border-blue-300 bg-blue-50' : 'border-gray-200'}`}>
            <div className="flex justify-between items-start mb-4">
                <div className="flex items-center space-x-2">
                    <span className="font-medium text-gray-700">
                        {isRoot ? 'Root Question' : `Question ${depth + 1}`}
                    </span>
                    {depth > 0 && (
                        <span className="text-xs bg-gray-100 px-2 py-1 rounded">
                            Depth: {depth}
                        </span>
                    )}
                </div>
                <div className="flex items-center space-x-2">
                    <button
                        type="button"
                        onClick={() => setShowOptions(!showOptions)}
                        className="text-gray-500 hover:text-gray-700"
                    >
                        {showOptions ? '▼' : '▶'}
                    </button>
                    {!isRoot && (
                        <button
                            type="button"
                            onClick={() => removeQuestion(question._id || question.id)}
                            className="text-red-600 hover:text-red-800"
                        >
                            Remove
                        </button>
                    )}
                </div>
            </div>

            <div className="space-y-4">
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Question Text *
                    </label>
                    <input
                        type="text"
                        value={question.question}
                        onChange={(e) => handleQuestionChange('question', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter your question"
                        required
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                        Question Type *
                    </label>
                    <select
                        value={question.questionType}
                        onChange={(e) => handleQuestionChange('questionType', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="radio">Single Choice (Radio)</option>
                        <option value="checkbox">Multiple Choice (Checkbox)</option>
                        <option value="dropdown">Dropdown</option>
                        <option value="text">Text Input</option>
                        <option value="rating">Rating</option>
                    </select>
                </div>

                <div className="flex items-center">
                    <input
                        type="checkbox"
                        id={`sameNext-${question.id}`}
                        checked={question.sameNextQuestionForAllOptions}
                        onChange={handleSameNextQuestionToggle}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                    />
                    <label htmlFor={`sameNext-${question.id}`} className="ml-2 text-sm text-gray-700">
                        All options lead to the same next question
                    </label>
                </div>

                {showOptions && (
                    <div className="mt-4 border-t pt-4">
                        <div className="flex justify-between items-center mb-4">
                            <h4 className="font-medium text-gray-700">Options</h4>
                            <button
                                type="button"
                                onClick={addOption}
                                className="px-3 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                            >
                                + Add Option
                            </button>
                        </div>

                        {(!question.options || question.options.length === 0) ? (
                            <p className="text-gray-500 text-sm italic">No options added yet</p>
                        ) : (
                            <div className="space-y-3">
                                {question.options.map((option, index) => (
                                    <OptionItem
                                        key={option.optionId || option._id || index}
                                        index={index}
                                        option={option}
                                        updateOption={updateOption}
                                        removeOption={removeOption}
                                        allQuestions={allQuestions}
                                        parentQuestionId={question._id || question.id}
                                        depth={depth + 1}
                                        questionType={question.questionType}
                                        addNewQuestion={null} // Handled by updateOption inside OptionItem
                                        updateNestedQuestion={updateQuestion}
                                        handleRemoveNestedQuestion={removeQuestion}
                                        parentSameNext={question.sameNextQuestionForAllOptions}
                                    />
                                ))}
                            </div>
                        )}

                        {question.sameNextQuestionForAllOptions && (
                            <div className="mt-6 border-t pt-4">
                                <div className="flex items-center justify-between mb-2">
                                    <h4 className="text-sm font-semibold text-blue-800">Shared Next Question</h4>
                                    {question.commonNextQuestion ? (
                                        <button
                                            type="button"
                                            onClick={handleRemoveSharedNextQuestion}
                                            className="text-xs px-2 py-1 bg-red-100 text-red-700 rounded"
                                        >
                                            Remove Shared Question
                                        </button>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={handleAddSharedNextQuestion}
                                            className="text-xs px-3 py-1 bg-blue-100 text-blue-700 rounded"
                                        >
                                            + Add Shared Question
                                        </button>
                                    )}
                                </div>
                                {question.commonNextQuestion && (
                                    <div className="ml-2 border-l-4 border-blue-400 pl-4 mt-2">
                                        <QuestionNode
                                            key={question.commonNextQuestion._id || question.commonNextQuestion.id}
                                            question={question.commonNextQuestion}
                                            updateQuestion={updateQuestion}
                                            removeQuestion={removeQuestion}
                                            isRoot={false}
                                            allQuestions={allQuestions}
                                            depth={depth + 1}
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};

// --- FORM BUILDER COMPONENT ---
const FormBuilder = ({ onCancel, onSave, existingForm }) => {
    const [formName, setFormName] = useState(existingForm?.name || '');
    const [formDescription, setFormDescription] = useState(existingForm?.description || '');
    const [questions, setQuestions] = useState(existingForm?.questions || []);

    // Sync state when existingForm changes (e.g., loaded after initial render)
    React.useEffect(() => {
        if (existingForm) {
            setFormName(existingForm.name || existingForm.formName || '');
            setFormDescription(existingForm.description || existingForm.formDescription || '');

            // Normalize questions to reconstruct commonNextQuestion state
            const normalizeQuestions = (list) => {
                if (!list) return [];
                return list.map(q => {
                    const normalized = { ...q };
                    // Look for nextIndependentQuestion or nextQuestion at root
                    const rootNext = q.nextIndependentQuestion || q.nextQuestion;
                    if (rootNext && !q.commonNextQuestion) {
                        normalized.commonNextQuestion = rootNext;
                        normalized.sameNextQuestionForAllOptions = true;
                    }

                    // Recurse into commonNextQuestion
                    if (normalized.commonNextQuestion) {
                        normalized.commonNextQuestion = normalizeQuestions([normalized.commonNextQuestion])[0];
                    }

                    // Recurse into options
                    if (normalized.options) {
                        normalized.options = normalized.options.map(opt => ({
                            ...opt,
                            nextQuestion: opt.nextQuestion ? normalizeQuestions([opt.nextQuestion])[0] : null
                        }));
                    }
                    return normalized;
                });
            };

            const initialQuestions = existingForm.questions ||
                (existingForm.formSchemaData ? [existingForm.formSchemaData] : []) ||
                (existingForm.startQuestionId ? (typeof existingForm.startQuestionId === 'object' ? [existingForm.startQuestionId] : []) : []);

            setQuestions(normalizeQuestions(initialQuestions));
        }
    }, [existingForm]);

    const [loading, setLoading] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [errorMessage, setErrorMessage] = useState('');

    const addQuestion = () => {
        const newQuestion = {
            id: `q_root_${Date.now()}`,
            question: '',
            questionType: 'radio',
            sameNextQuestionForAllOptions: false,
            options: [],
            isRootQuestion: questions.length === 0
        };
        setQuestions([...questions, newQuestion]);
    };

    // Custom Hook or logic to manage the recursive state would be better, but implementing `updateQuestion` recursively:
    // Since the provided `QuestionNode` modifies `question` prop which comes from `OptionItem`'s `nextQuestion`...
    // The state is actually a tree starting from root.
    // The user's provided `FormBuilder` uses a flat `questions` array for the UI but `handleSubmit` sends `rootQuestion`.
    // Wait, `QuestionNode` is recursive.
    // The `FormBuilder` provided has: `isRootQuestion: questions.length === 0`.
    // And `const rootQuestion = questions.find(q => q.isRootQuestion) || questions[0];`
    // This implies `questions` might only hold the ROOT list?
    // But `addQuestion` adds to `questions`.
    // If we have multiple roots? The backend supports one `startQuestionId`.
    // So we should enforce one root.

    // Fix: Initialize with one root if empty.
    React.useEffect(() => {
        if (questions.length === 0 && !loading) {
            const newQuestion = {
                id: `q_root_${Date.now()}`,
                question: '',
                questionType: 'radio',
                sameNextQuestionForAllOptions: false,
                options: [],
                isRootQuestion: true
            };
            setQuestions([newQuestion]);
        }
    }, [questions.length, loading]);

    const updateQuestion = (id, updatedQuestion) => {
        setQuestions(prevQuestions => {
            const updateNode = (node) => {
                if (!node) return null;
                const nodeId = node._id || node.id;
                if (nodeId === id) {
                    return { ...node, ...updatedQuestion };
                }

                // Check shared next question
                if (node.commonNextQuestion) {
                    const updatedCommon = updateNode(node.commonNextQuestion);
                    if (updatedCommon !== node.commonNextQuestion) {
                        return { ...node, commonNextQuestion: updatedCommon };
                    }
                }

                // Check options
                if (node.options) {
                    const updatedOptions = node.options.map(opt => {
                        if (opt.nextQuestion) {
                            const updatedNext = updateNode(opt.nextQuestion);
                            if (updatedNext !== opt.nextQuestion) {
                                return { ...opt, nextQuestion: updatedNext };
                            }
                        }
                        return opt;
                    });

                    // Only return new object if options changed
                    const optionsChanged = updatedOptions.some((opt, i) => opt !== node.options[i]);
                    if (optionsChanged) {
                        return { ...node, options: updatedOptions };
                    }
                }
                return node;
            };

            return prevQuestions.map(q => updateNode(q));
        });
    };

    const removeQuestion = (id) => {
        // Similar recursive removal
        // Actually, we usually only remove nested questions via OptionItem's "Remove Next Question".
        // The top level "Remove" button remove root questions (but we only have 1 root usually).
        setQuestions(questions.filter(q => (q._id || q.id) !== id));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const rootQuestion = questions.find(q => q.isRootQuestion) || questions[0];
        if (!rootQuestion) {
            setErrorMessage('At least one question is required');
            return;
        }
        if (!formName.trim()) {
            setErrorMessage('Form name is required');
            return;
        }
        // Transform internal schema to backend-friendly schema
        const transformToBackendSchema = (q) => {
            if (!q) return null;
            const transformed = { ...q };

            // If it's a shared next question, map to 'nextIndependentQuestion' at root
            if (q.sameNextQuestionForAllOptions && q.commonNextQuestion) {
                transformed.nextIndependentQuestion = transformToBackendSchema(q.commonNextQuestion);
                // The user said: "not send any options array"
                delete transformed.options;
                // Also ensures nextQuestion is NOT sent at root if nextIndependentQuestion is present
                delete transformed.nextQuestion;
            } else if (transformed.options) {
                // Otherwise map individual option paths
                transformed.options = transformed.options.map(opt => ({
                    ...opt,
                    nextQuestion: transformToBackendSchema(opt.nextQuestion)
                }));
            }

            // Clean up internal frontend-only property
            delete transformed.commonNextQuestion;
            return transformed;
        };

        const backendRootQuestion = transformToBackendSchema(rootQuestion);

        const formSchemaData = {
            formName: formName.trim(),
            formDescription: formDescription.trim(),
            formSchemaData: backendRootQuestion
        };
        setLoading(true);
        setErrorMessage('');
        setSuccessMessage('');
        try {
            console.log("This is the transformed form data : ", formSchemaData);

            // Call prop onSave if provided (to integrate with Forms.js logic)
            if (onSave) {
                await onSave(formSchemaData);
            } else {
                // Fallback to direct API call if used standalone
                await formsAPI.createForm(formSchemaData);
            }

            setSuccessMessage('Form processed successfully!');

            if (!onSave) {
                // Only clear if standalone, otherwise parent handles close/refresh
                setFormName('');
                setFormDescription('');
                setQuestions([]);
            }
        } catch (error) {
            setErrorMessage(error.response?.data?.message || error.message || 'Failed to create form');
            console.error('Error creating form:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Form Header */}
            <div className="bg-white p-6 rounded-lg shadow">
                <h2 className="text-xl font-semibold mb-4">Form Details</h2>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Form Name *
                        </label>
                        <input
                            type="text"
                            value={formName}
                            onChange={(e) => setFormName(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Enter form name"
                            required
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                            Form Description
                        </label>
                        <textarea
                            value={formDescription}
                            onChange={(e) => setFormDescription(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            placeholder="Enter form description"
                            rows="3"
                        />
                    </div>
                </div>
            </div>

            {/* Questions Section */}
            <div className="bg-white p-6 rounded-lg shadow">
                <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-semibold">Questions</h2>
                    {/* We generally only want 1 root question. If we have one, don't show Add button at top level?
              Or allow multiple roots (unlikely for this schema). 
              The schema has `startQuestionId` (singular). So ONE root. */}
                    {questions.length === 0 && (
                        <button
                            type="button"
                            onClick={addQuestion}
                            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                            + Add Start Question
                        </button>
                    )}
                </div>

                {questions.length === 0 ? (
                    <div className="text-center py-8 text-gray-500">
                        <p>No questions added yet. Click "Add Start Question" to start.</p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {questions.map((question, index) => (
                            <QuestionNode
                                key={question._id || question.id}
                                question={question}
                                updateQuestion={updateQuestion}
                                removeQuestion={removeQuestion}
                                isRoot={index === 0}
                                allQuestions={questions}
                                depth={0}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Messages */}
            {successMessage && (
                <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded">
                    {successMessage}
                </div>
            )}

            {errorMessage && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
                    {errorMessage}
                </div>
            )}

            {/* Submit Button */}
            <div className="flex justify-end gap-3">
                {onCancel && (
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-6 py-3 bg-gray-200 text-gray-700 rounded-md hover:bg-gray-300"
                    >
                        Cancel
                    </button>
                )}
                <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={loading || questions.length === 0}
                    className="px-6 py-3 bg-blue-600 text-white rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading ? 'Saving...' : 'Save Form'}
                </button>
            </div>
        </div>
    );
};

export default FormBuilder;