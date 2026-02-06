export const mockForms = [
  {
    _id: "form_001",
    formName: "Customer Feedback",
    formDescription: "We value your feedback to improve our services.",
    type: "Feedback",
    active: true,
    planlink: "plan_001",
    createdAt: "2023-10-01T10:00:00Z",
    formSchemaData: {
      id: "root_q1",
      question: "How would you rate our service?",
      questionType: "rating",
      sameNextQuestionForAllOptions: true,
      isRootQuestion: true,
      options: [
        {
          optionId: "opt_1",
          optionValue: "1 Star",
          isFormEnds: false,
          nextQuestion: {
            id: "q2",
            question: "What didn't you like?",
            questionType: "text",
            isRootQuestion: false,
            options: []
          }
        },
        {
          optionId: "opt_5",
          optionValue: "5 Stars",
          isFormEnds: true
        }
      ]
    }
  },
  {
    _id: "form_002",
    formName: "Testing-2",
    formDescription: "This is formDFescription",
    type: "Test",
    active: true,
    planlink: null,
    createdAt: "2023-10-05T12:00:00Z",
    formSchemaData: {
      id: "root_q2",
      question: "What is your favorite color?",
      questionType: "radio",
      sameNextQuestionForAllOptions: false,
      isRootQuestion: true,
      options: [
        {
          optionId: "red",
          optionValue: "Red",
          isFormEnds: false,
          nextQuestion: {
            id: "q_red_reason",
            question: "Why do you like Red?",
            questionType: "text",
            isRootQuestion: false,
            options: []
          }
        },
        {
          optionId: "blue",
          optionValue: "Blue",
          isFormEnds: true
        }
      ]
    }
  },
  {
      _id: "form_003",
      formName: "FirstForm",
      formDescription: "Random TestingForm",
      type: "Survey",
      active: true,
      createdAt: "2023-10-10T15:30:00Z",
      formSchemaData: {
        id: "root_q3",
        question: "Do you like coding?",
        questionType: "radio",
        isRootQuestion: true,
        options: [
            { optionId: "yes", optionValue: "Yes", isFormEnds: true },
            { optionId: "no", optionValue: "No", isFormEnds: true }
        ]
      }
  }
];

export const mockPlans = [
  {
    _id: "plan_001",
    name: "Basic Plan",
    description: "Starter plan for small businesses",
    price: 29.99,
    frequency: "Monthly",
    durationsMonths: 1,
    discountPercent: 0,
    subscribedDate: "2023-01-01",
    formType: "Feedback",
    active: true
  },
  {
    _id: "plan_002",
    name: "Premium Plan",
    description: "All inclusive access",
    price: 299.99,
    frequency: "Yearly",
    durationsMonths: 12,
    discountPercent: 10,
    subscribedDate: "2023-06-15",
    formType: "Survey",
    active: true
  }
];

export const mockResponses = [
    {
        _id: "resp_001",
        formId: "form_001",
        formName: "Customer Feedback",
        formType: "Feedback",
        submitters_email: "user@example.com",
        customer: { name: "Alice", email: "alice@example.com" },
        status: "pending",
        createdAt: "2023-10-02T11:00:00Z",
        responses: [
            { question: "How would you rate our service?", answer: "5 Stars" }
        ]
    }
];

export const mockUsers = [
    { _id: "user_001", email: "alice@example.com", name: "Alice", user_metadata: { username: "AliceUser" } },
    { _id: "user_002", email: "bob@example.com", name: "Bob", user_metadata: { username: "BobUser" } }
];