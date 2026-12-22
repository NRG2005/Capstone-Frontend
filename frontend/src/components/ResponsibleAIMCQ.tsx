import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { X, CheckCircle, XCircle, RotateCcw } from "lucide-react";
import { apiUrl } from "@/config/api";

interface MCQQuestion {
  id: number;
  difficulty: string;
  category: string;
  question: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  student_response?: string | null;
  correct_response: string;
  explanation: string;
  source: string;
}

interface ResponsibleAIMCQProps {
  isOpen: boolean;
  onClose: () => void;
  onTestComplete: (score: number, total: number, answers: Record<number, string>) => void;
}

export default function ResponsibleAIMCQ({ isOpen, onClose, onTestComplete }: ResponsibleAIMCQProps) {
  const [questions, setQuestions] = useState<MCQQuestion[]>([]);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [showResults, setShowResults] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Load questions from your responsible_ai_mcq.json file
  useEffect(() => {
    const loadQuestions = async () => {
      try {
        setIsLoading(true);
        // Your MCQ questions from the uploaded JSON file
        const mcqData = {
          questions: [
            {
              id: 1,
              difficulty: "Easy",
              category: "Conceptual Recall",
              question: "What is the primary definition of a \"Black Swan\" event in the context of AI Robustness?",
              options: {
                A: "A common, everyday error that the model makes frequently.",
                B: "An event that is an outlier, lies outside typical expectations, and has an extreme impact.",
                C: "A theoretical event that is mathematically impossible to occur.",
                D: "A deliberate attack by a hacker to steal model weights."
              },
              student_response: null,
              correct_response: "B",
              explanation: "Black Swan events are characterized by their rarity, extreme impact, and retrospective predictability. In AI robustness, these represent unexpected failures that can have severe consequences.",
              source: "Robustness"
            },
            {
              id: 2,
              difficulty: "Easy",
              category: "Conceptual Recall",
              question: "Which type of distribution shift occurs when the input distribution P(x) changes between training and testing, but the relationship between inputs and outputs P(y|x) remains the same?",
              options: {
                A: "Label Shift",
                B: "Concept Shift",
                C: "Covariate Shift",
                D: "Prior Probability Shift"
              },
              student_response: null,
              correct_response: "C",
              explanation: "Covariate shift occurs when the input distribution changes but the conditional distribution P(y|x) remains unchanged. This is common when deploying models in different environments.",
              source: "Robustness"
            },
            {
              id: 3,
              difficulty: "Easy",
              category: "Conceptual Recall",
              question: "In the context of robustness datasets, what does the \"C\" in \"ImageNet-C\" stand for?",
              options: {
                A: "Classification",
                B: "Convolution",
                C: "Corruption",
                D: "Context"
              },
              student_response: null,
              correct_response: "C",
              explanation: "ImageNet-C is a robustness benchmark that applies various corruptions (noise, blur, weather effects, etc.) to ImageNet images to test model robustness.",
              source: "Robustness"
            },
            {
              id: 4,
              difficulty: "Easy",
              category: "Conceptual Recall",
              question: "Which data augmentation technique involves creating a new image by taking a weighted average (convex combination) of two existing images and their labels?",
              options: {
                A: "Cutout",
                B: "MixUp",
                C: "Solarize",
                D: "Rotation"
              },
              student_response: null,
              correct_response: "B",
              explanation: "MixUp creates virtual training examples by combining pairs of examples and their labels using convex combinations, improving model generalization and robustness.",
              source: "Robustness"
            },
            {
              id: 5,
              difficulty: "Medium",
              category: "Application & Comparison",
              question: "A medical diagnosis model is trained on data from a normal year. It is then deployed during a flu pandemic where the prevalence of the \"Flu\" label is much higher, though the symptoms for flu haven't changed. What type of distribution shift is this?",
              options: {
                A: "Covariate Shift",
                B: "Concept Shift",
                C: "Label Shift (Prior Probability Shift)",
                D: "Image Corruption"
              },
              student_response: null,
              correct_response: "C",
              explanation: "Label shift occurs when the marginal distribution of labels P(y) changes while P(x|y) remains the same. The pandemic changed flu prevalence but not flu symptoms.",
              source: "Robustness"
            },
            {
              id: 6,
              difficulty: "Medium",
              category: "Application & Comparison",
              question: "How does the \"AugMix\" data augmentation method differ from standard \"AutoAugment\"?",
              options: {
                A: "AugMix requires training thousands of proxy networks to find the best policy.",
                B: "AugMix mixes outputs from multiple parallel augmentation chains with the original image to keep it recognizable while adding diversity.",
                C: "AugMix simply rotates the image by 90 degrees without any other changes.",
                D: "AugMix deletes random patches of the image to simulate occlusion."
              },
              student_response: null,
              correct_response: "B",
              explanation: "AugMix applies multiple augmentation chains in parallel and mixes them with the original image, preserving recognizability while increasing diversity for better robustness.",
              source: "Robustness-2"
            },
            {
              id: 7,
              difficulty: "Medium",
              category: "Application & Comparison", 
              question: "Which of the following best describes the difference between \"Mediocrist\" and \"Extremist\" events in risk analysis?",
              options: {
                A: "Mediocrist events are rare and high-impact, while Extremist events are common and low-impact.",
                B: "Mediocrist events are dominated by the \"tyranny of the collective\" (predictable average), while Extremist events are dominated by a single \"Black Swan\" (rare outlier).",
                C: "Mediocrist events follow a Long Tail distribution, while Extremist events follow a Gaussian distribution.",
                D: "Both types of events are equally easy for AI models to predict."
              },
              student_response: null,
              correct_response: "B",
              explanation: "Mediocrist events follow predictable patterns dominated by averages, while Extremist events are characterized by rare, high-impact outliers that dominate the overall impact.",
              source: "Robustness"
            },
            {
              id: 8,
              difficulty: "Hard",
              category: "Analysis & Synthesis",
              question: "Why is \"PIXMix\" considered to improve safety metrics better than standard \"MixUp\"?",
              options: {
                A: "Because it mixes the training image with a clean image from the same dataset, reinforcing the original distribution.",
                B: "Because it mixes the training image with an image from a different dataset (like fractals), forcing the model to learn robust features rather than memorizing simple interpolations.",
                C: "Because it uses a specialized \"Solarize\" filter that removes all color information.",
                D: "Because it reduces the number of parameters in the model, preventing overfitting."
              },
              student_response: null,
              correct_response: "B",
              explanation: "PIXMix improves robustness by mixing training images with diverse, out-of-distribution images (like fractals), preventing the model from learning simple interpolation shortcuts.",
              source: "Robustness-2"
            },
            {
              id: 9,
              difficulty: "Hard",
              category: "Analysis & Synthesis",
              question: "Consider a scenario where browsing history data from 2019 is used to recommend products in 2021 (post-pandemic). The user's input data (browsing logs) looks similar, but the relationship between \"watching travel videos\" and \"booking a flight\" has broken. This is an example of:",
              options: {
                A: "Covariate Shift because the input distribution changed.",
                B: "Label Shift because people are buying fewer things.",
                C: "Concept Shift because the mapping function P(y|x) (behavior → outcome) has changed.",
                D: "Adversarial Attack because the data was manipulated."
              },
              student_response: null,
              correct_response: "C",
              explanation: "Concept shift occurs when the relationship between inputs and outputs changes. The pandemic changed how browsing behavior relates to purchasing decisions.",
              source: "Robustness"
            },
            {
              id: 10,
              difficulty: "Hard",
              category: "Analysis & Synthesis",
              question: "\"ImageNet-A\" relies on selecting \"natural adversarial examples.\" What is the specific criteria for an image to be included in this dataset?",
              options: {
                A: "It must be an image that has been digitally altered with Gaussian noise to fool the model.",
                B: "It must be a style-transferred image (e.g., a painting) of a common object.",
                C: "It must be a real, unaltered image that a strong model (like ResNet-50) classifies incorrectly with high confidence.",
                D: "It must be an image taken from a different viewpoint, such as from below or above."
              },
              student_response: null,
              correct_response: "C",
              explanation: "ImageNet-A contains natural images that cause strong models to fail with high confidence, representing real-world adversarial examples without artificial manipulation.",
              source: "Robustness-2"
            }
          ]
        };

        setQuestions(mcqData.questions);
        setIsLoading(false);
      } catch (error) {
        console.error('Error loading MCQ questions:', error);
        setIsLoading(false);
      }
    };

    if (isOpen) {
      loadQuestions();
    }
  }, [isOpen]);

  const handleAnswerSelect = (questionId: number, answer: string) => {
    setSelectedAnswers(prev => ({
      ...prev,
      [questionId]: answer
    }));

    // Update student response in questions data for chatbot training
    setQuestions(prev => prev.map(q => 
      q.id === questionId 
        ? { ...q, student_response: answer }
        : q
    ));
  };

  const handleSubmitQuiz = () => {
    // Calculate score
    let correct = 0;
    questions.forEach(q => {
      if (selectedAnswers[q.id] === q.correct_response) {
        correct++;
      }
    });

    // Send data to chatbot for training
    sendToChatbotTraining(questions, selectedAnswers, correct);

    setShowResults(true);
    onTestComplete(correct, questions.length, selectedAnswers);
  };

  const sendToChatbotTraining = async (questionsData: MCQQuestion[], answers: Record<number, string>, score: number) => {
    try {
      // Prepare training data for chatbot in the EXACT format it expects
      const chatbotMCQData = {
        quiz: {
          course_code: "CS24RA501",
          title: "Responsible AI - Robustness and Distribution Shifts",
          description: "Assessment on AI robustness concepts, black swan events, distribution shifts, and data augmentation techniques",
          total_questions: questionsData.length,
          timestamp: new Date().toISOString(),
          questions: questionsData.map(q => ({
            id: q.id,
            difficulty: q.difficulty,
            category: q.category,
            question: q.question,
            options: q.options,
            student_response: answers[q.id] || null,
            correct_response: q.correct_response,
            explanation: q.explanation,
            source: q.source
          }))
        }
      };

      console.log('💾 Sending Responsible AI MCQ data to API...');
      console.log('📊 Score:', score, '/', questionsData.length);
      console.log('📋 Answered:', Object.keys(answers).length, 'questions');
      
      // Send to backend API to save for chatbot
      try {
        const response = await fetch(apiUrl('/api/save-mcq-responses'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(chatbotMCQData)
        });

        if (response.ok) {
          const result = await response.json();
          console.log('✅ MCQ data saved successfully:', result);
          alert(`✅ Quiz submitted! Score: ${result.score}/${result.answered}\n\nYour responses have been saved. Restart the chatbot to see personalized help!`);
        } else {
          const errorData = await response.json();
          throw new Error(errorData.error || 'Failed to save MCQ data');
        }
      } catch (apiError) {
        console.error('❌ API Error:', apiError);
        alert(`❌ Error: Could not connect to MCQ API server.\n\nMake sure the API is running:\npython3 mcq_api.py\n\nFalling back to manual download...`);
        
        // Fallback: Download the file manually
        const fileContent = JSON.stringify(chatbotMCQData, null, 2);
        const blob = new Blob([fileContent], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'responsible_ai_mcq.json';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        console.log('📁 Manual Download: Move file to backend/chatbot/data/responsible_ai_mcq.json');
      }
      
      // Also store in localStorage for backup (with timestamp)
      localStorage.setItem('latestQuizData', JSON.stringify(chatbotMCQData));
      localStorage.setItem('latestQuizType', 'responsible-ai');
      localStorage.setItem('latestQuizTimestamp', new Date().toISOString());

    } catch (error) {
      console.error('Error sending data to chatbot:', error);
      alert('❌ Error submitting quiz. Please check console.');
    }
  };

  const getStudentStrengths = (questionsData: MCQQuestion[], answers: Record<number, string>) => {
    const correctByCategory: Record<string, number> = {};
    const totalByCategory: Record<string, number> = {};

    questionsData.forEach(q => {
      const category = q.category;
      totalByCategory[category] = (totalByCategory[category] || 0) + 1;
      
      if (answers[q.id] === q.correct_response) {
        correctByCategory[category] = (correctByCategory[category] || 0) + 1;
      }
    });

    return Object.keys(correctByCategory)
      .filter(category => (correctByCategory[category] / totalByCategory[category]) >= 0.7)
      .map(category => ({
        area: category,
        score: Math.round((correctByCategory[category] / totalByCategory[category]) * 100)
      }));
  };

  const getStudentWeaknesses = (questionsData: MCQQuestion[], answers: Record<number, string>) => {
    const incorrectQuestions = questionsData.filter(q => answers[q.id] !== q.correct_response);
    return incorrectQuestions.map(q => ({
      topic: q.source,
      question: q.question,
      difficulty: q.difficulty,
      category: q.category
    }));
  };

  const calculateScore = () => {
    let correct = 0;
    questions.forEach(q => {
      if (selectedAnswers[q.id] === q.correct_response) {
        correct++;
      }
    });
    return { correct, total: questions.length, percentage: Math.round((correct / questions.length) * 100) };
  };

  const resetQuiz = () => {
    setSelectedAnswers({});
    setShowResults(false);
    setCurrentQuestionIndex(0);
    setQuestions(prev => prev.map(q => ({ ...q, student_response: null })));
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold">Responsible AI - MCQ Assessment</h2>
            <p className="text-sm text-gray-600">AI Robustness and Distribution Shifts</p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-6">
          {isLoading ? (
            <div className="text-center py-8">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
              <p className="mt-4 text-gray-600">Loading questions...</p>
            </div>
          ) : !showResults ? (
            <div className="space-y-6">
              <div className="flex justify-between items-center mb-6">
                <Badge className="bg-blue-100 text-blue-800">
                  {questions.length} Questions
                </Badge>
                <div className="text-sm text-gray-600">
                  Progress: {Object.keys(selectedAnswers).length}/{questions.length}
                </div>
              </div>

              {questions.map((question, index) => (
                <Card key={question.id} className="border-blue-200">
                  <CardHeader className="pb-3">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-base font-medium">
                        Question {question.id}: {question.question}
                      </CardTitle>
                      <div className="flex gap-2 flex-shrink-0 ml-4">
                        <Badge variant="outline" className="text-xs">
                          {question.difficulty}
                        </Badge>
                        <Badge variant="secondary" className="text-xs">
                          {question.category}
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {Object.entries(question.options).map(([key, value]) => (
                        <label
                          key={key}
                          className={`flex items-center space-x-3 p-3 rounded-lg border cursor-pointer transition-all ${
                            selectedAnswers[question.id] === key
                              ? 'border-blue-500 bg-blue-50'
                              : 'border-gray-200 hover:border-blue-300 hover:bg-blue-25'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`question-${question.id}`}
                            value={key}
                            checked={selectedAnswers[question.id] === key}
                            onChange={() => handleAnswerSelect(question.id, key)}
                            className="text-blue-600 focus:ring-blue-500"
                          />
                          <span className="font-medium text-blue-600 min-w-[20px]">{key}.</span>
                          <span className="text-gray-700">{value}</span>
                        </label>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}

              <div className="flex justify-center pt-4">
                <Button 
                  onClick={handleSubmitQuiz}
                  disabled={Object.keys(selectedAnswers).length !== questions.length}
                  className="bg-blue-600 hover:bg-blue-700"
                  size="lg"
                >
                  Submit Assessment
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Results Summary */}
              <div className="text-center bg-blue-50 rounded-lg p-6">
                <h3 className="text-2xl font-bold text-blue-800 mb-2">Assessment Complete!</h3>
                <div className="text-4xl font-bold text-blue-600 mb-2">
                  {calculateScore().percentage}%
                </div>
                <p className="text-gray-600 mb-4">
                  You answered {calculateScore().correct} out of {calculateScore().total} questions correctly
                </p>
                <div className="flex justify-center gap-4">
                  <Button onClick={resetQuiz} variant="outline" className="border-blue-600 text-blue-600">
                    <RotateCcw className="h-4 w-4 mr-2" />
                    Retake Assessment
                  </Button>
                  <Button onClick={onClose} className="bg-blue-600 hover:bg-blue-700">
                    Close
                  </Button>
                </div>
              </div>

              {/* Detailed Results */}
              <div className="space-y-4">
                <h4 className="text-lg font-semibold">Review Your Answers</h4>
                {questions.map((question) => (
                  <Card key={question.id} className="border-blue-200">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">{question.question}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium">Your answer:</span>
                          <Badge 
                            variant={selectedAnswers[question.id] === question.correct_response ? "default" : "destructive"}
                            className={`flex items-center gap-1 ${selectedAnswers[question.id] === question.correct_response ? "bg-green-100 text-green-800" : ""}`}
                          >
                            {selectedAnswers[question.id] === question.correct_response ? 
                              <CheckCircle className="h-3 w-3" /> : 
                              <XCircle className="h-3 w-3" />
                            }
                            {selectedAnswers[question.id]} - {question.options[selectedAnswers[question.id] as keyof typeof question.options]}
                          </Badge>
                        </div>
                        {selectedAnswers[question.id] !== question.correct_response && (
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium">Correct answer:</span>
                            <Badge className="bg-green-100 text-green-800 flex items-center gap-1">
                              <CheckCircle className="h-3 w-3" />
                              {question.correct_response} - {question.options[question.correct_response as keyof typeof question.options]}
                            </Badge>
                          </div>
                        )}
                        <div className="bg-blue-50 p-3 rounded-lg">
                          <p className="text-sm text-blue-800">
                            <strong>Explanation:</strong> {question.explanation}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}