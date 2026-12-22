import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import Chatbot from "./Chatbot";
import { 
  X, 
  CheckCircle, 
  XCircle, 
  Trophy, 
  Target, 
  BookOpen,
  Sparkles,
  Heart,
  ThumbsUp,
  AlertCircle
} from "lucide-react";

interface MCQQuestion {
  id: number;
  question: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correct_answer: string;
  explanation: string;
  difficulty: "Easy" | "Medium" | "Hard";
  section: string;
}

interface MCQTestProps {
  isOpen: boolean;
  onClose: () => void;
  onTestComplete: (score: number, total: number, answers: Record<number, string>) => void;
}

const mcqQuestions: MCQQuestion[] = [
  {
    id: 1,
    question: "What is the primary goal of image segmentation?",
    options: {
      A: "To enhance the contrast and brightness of an image for better visualization.",
      B: "To partition a digital image into multiple meaningful segments or regions to simplify its analysis.",
      C: "To compress image data by removing redundant pixel information.",
      D: "To remove noise from an image using spatial or frequency domain filtering."
    },
    correct_answer: "B",
    explanation: "The primary goal of segmentation is 'to simplify or change the representation of an image into something that is more meaningful and easier to analyze'. This directly aligns with option B.",
    difficulty: "Easy",
    section: "Foundational Concepts"
  },
  {
    id: 2,
    question: "According to the formal definition of segmentation, the condition that every pixel in the image must be assigned to a region is known as the 'completeness' rule. Which mathematical expression represents this rule, where R is the entire image region and Ri are the subregions?",
    options: {
      A: "Ri∩Rj=∅ for all i≠j",
      B: "Ri is a connected set",
      C: "⋃i=1nRi=R",
      D: "Q(Ri)=TRUE"
    },
    correct_answer: "C",
    explanation: "The completeness rule states that 'the segmentation must be complete; every single pixel must belong to a region'. The mathematical representation is that the union of all subregions must equal the original region R, which is expressed as ⋃i=1nRi=R.",
    difficulty: "Easy",
    section: "Foundational Concepts"
  },
  {
    id: 3,
    question: "The logical predicate Q is central to the definition of a region in segmentation. What are the two conditions that the predicate Q must satisfy regarding a region Ri and its adjacent regions Rj?",
    options: {
      A: "Q(Ri) must be TRUE, and Q(Rj) must be TRUE.",
      B: "Q(Ri) must be TRUE, and Q(Ri∪Rj) must be FALSE for any adjacent region Rj.",
      C: "Q(Ri) must be FALSE, and Q(Ri∪Rj) must be TRUE for any adjacent region Rj.",
      D: "Q(Ri∪Rj) must be TRUE for all adjacent regions Ri and Rj."
    },
    correct_answer: "B",
    explanation: "Rule (d) states that for any region Ri, the predicate must be true: Q(Ri)=TRUE. Rule (e) states that for any two adjacent regions Ri and Rj, the predicate applied to their union must be false: Q(Ri∪Rj)=FALSE. This ensures that regions are both internally homogeneous and externally distinct from their neighbors.",
    difficulty: "Easy",
    section: "Foundational Concepts"
  },
  {
    id: 4,
    question: "Nearly all segmentation algorithms are based on one of two basic principles regarding the properties of image intensity values. What are these two foundational principles?",
    options: {
      A: "Smoothing and sharpening.",
      B: "The spatial domain and the frequency domain.",
      C: "Discontinuity and similarity.",
      D: "Linear and non-linear operations."
    },
    correct_answer: "C",
    explanation: "Nearly all segmentation algorithms are based on one of two basic principles regarding the intensity values of pixels in an image: discontinuity and similarity. The first category partitions an image based on abrupt changes (discontinuity), while the second partitions it into regions that are similar according to predefined criteria.",
    difficulty: "Easy",
    section: "Foundational Concepts"
  },
  {
    id: 5,
    question: "Image segmentation is a core technology in many modern fields. Which of the following is a primary application that relies heavily on real-time semantic segmentation for scene understanding?",
    options: {
      A: "Digital audio watermarking.",
      B: "Relational database management.",
      C: "Cryptographic key exchange.",
      D: "Autonomous vehicles."
    },
    correct_answer: "D",
    explanation: "Autonomous vehicles use segmentation for 'identifying drivable areas, pedestrians, other vehicles, and traffic signs'. This is a critical component of scene understanding for self-driving cars.",
    difficulty: "Easy",
    section: "Foundational Concepts"
  },
  {
    id: 6,
    question: "Consider a segmentation process where the predicate is defined as Q(Rk)=TRUE if all pixels in region Rk have an intensity value greater than 150. In which of the following scenarios would this predicate lead to a violation of condition (e), which states that Q(Ri∪Rj)=FALSE for any two adjacent regions Ri and Rj?",
    options: {
      A: "An image with one region of intensity 160 adjacent to a region of intensity 120.",
      B: "An image where a region of intensity 160 is completely surrounded by a region of intensity 170.",
      C: "An image with a single, uniform region of intensity 200.",
      D: "An image where a region of intensity 140 is adjacent to a region of intensity 145."
    },
    correct_answer: "B",
    explanation: "Condition (e) requires that adjacent regions be different with respect to the predicate Q. In scenario (B), region Ri has intensity 160, so Q(Ri) is TRUE. The adjacent region Rj has intensity 170, so Q(Rj) is also TRUE. When these two regions are merged, every pixel in their union (Ri∪Rj) still has an intensity greater than 150. Therefore, Q(Ri∪Rj) is TRUE, which violates condition (e).",
    difficulty: "Medium",
    section: "Theoretical Application"
  },
  {
    id: 7,
    question: "A footnote in the textbook suggests a compound predicate can be used for complex segmentation tasks. Imagine you need to segment a dark, highly textured region (e.g., a patch of charcoal gray carpet) from a dark, smooth background (e.g., a polished black stone floor). Which of the following compound predicates would be most effective for this task?",
    options: {
      A: "Q(Rk)=TRUE if (average intensity in Rk<100) OR (standard deviation of intensity in Rk>20).",
      B: "Q(Rk)=TRUE if (average intensity in Rk<100) AND (standard deviation of intensity in Rk>20).",
      C: "Q(Rk)=TRUE if (average intensity in Rk>100) AND (standard deviation of intensity in Rk<20).",
      D: "Q(Rk)=TRUE if (average intensity in Rk<100) AND (standard deviation of intensity in Rk<20)."
    },
    correct_answer: "B",
    explanation: "The goal is to find a region that is both dark (low average intensity) and textured (high variation, or high standard deviation). The compound predicate in (B) correctly uses the AND operator to require both conditions to be met simultaneously: (average intensity < 100) AND (standard deviation > 20).",
    difficulty: "Medium",
    section: "Theoretical Application"
  },
  {
    id: 8,
    question: "Modern computer vision distinguishes between semantic, instance, and panoptic segmentation. What is the key characteristic that makes panoptic segmentation a comprehensive, unified approach?",
    options: {
      A: "It assigns a class label to every pixel but does not distinguish between different objects of the same class.",
      B: "It detects and segments individual objects but allows their masks to overlap and does not label background pixels.",
      C: "It assigns every pixel in the image both a semantic class label and a unique instance ID, ensuring there are no overlapping segments or unlabeled pixels.",
      D: "It is a specialized form of instance segmentation that only works on countable objects and ignores background regions."
    },
    correct_answer: "C",
    explanation: "Panoptic segmentation provides a unified output by assigning every pixel in an image two labels: a semantic label (e.g., 'car', 'road') and an instance ID (e.g., 'car_1', 'car_2'). A key rule is that the resulting segments cannot overlap. This combines the comprehensive classification of semantic segmentation with the object separation of instance segmentation.",
    difficulty: "Hard",
    section: "Advanced and Contemporary Topics"
  },
  {
    id: 9,
    question: "The Panoptic Quality (PQ) metric was developed to evaluate the performance of panoptic segmentation models. How is the PQ metric calculated?",
    options: {
      A: "It is the sum of the average Intersection over Union (IoU) of matched segments and the F1 score of the matches.",
      B: "It is the average of the Segmentation Quality (SQ), which measures pixel accuracy, and the Recognition Quality (RQ), which measures recall.",
      C: "It is the product of the Segmentation Quality (SQ), defined as the average IoU of matched segments, and the Recognition Quality (RQ), defined as the F1 score of the matches.",
      D: "It is calculated by taking the mean Intersection over Union (mIoU) over all 'thing' classes and ignoring all 'stuff' classes."
    },
    correct_answer: "C",
    explanation: "The Panoptic Quality (PQ) metric is explicitly defined as the product of two components: Segmentation Quality (SQ) and Recognition Quality (RQ). SQ is the average Intersection over Union (IoU) of correctly matched predicted and ground-truth segments. RQ is the F1 score, which balances the precision and recall of the matching process. The final formula is PQ = SQ × RQ.",
    difficulty: "Hard",
    section: "Advanced and Contemporary Topics"
  },
  {
    id: 10,
    question: "In panoptic segmentation, image content is often categorized into 'things' (countable, distinct objects like cars or people) and 'stuff' (amorphous, uncountable regions like the sky or road). How do state-of-the-art panoptic segmentation frameworks typically resolve an overlap or conflict between a predicted 'thing' segment and a predicted 'stuff' segment?",
    options: {
      A: "The 'stuff' prediction is always favored, as it typically covers a larger area.",
      B: "The conflict is resolved by creating a new, separate 'overlap' class.",
      C: "The 'thing' prediction is favored, as the priority is to delineate individual object instances.",
      D: "The pixel is assigned to whichever class has a higher confidence score, regardless of whether it is a 'thing' or 'stuff'."
    },
    correct_answer: "C",
    explanation: "In cases where a countable object ('thing') and an amorphous region ('stuff') overlap, panoptic segmentation frameworks resolve the discrepancy by favoring the 'thing' instance. The rationale is that the priority is to delineate individual object instances.",
    difficulty: "Hard",
    section: "Advanced and Contemporary Topics"
  }
];

export default function MCQTest({ isOpen, onClose, onTestComplete }: MCQTestProps) {
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [answers, setAnswers] = useState<{ [key: number]: string }>({});
  const [showResults, setShowResults] = useState(false);
  const [testScore, setTestScore] = useState({ correct: 0, total: 0, percentage: 0 });
  const [showChatbot, setShowChatbot] = useState(false);

  const handleAnswerSelect = (answer: string) => {
    setAnswers(prev => ({
      ...prev,
      [mcqQuestions[currentQuestion].id]: answer
    }));
  };

  const handleNext = () => {
    if (currentQuestion < mcqQuestions.length - 1) {
      setCurrentQuestion(currentQuestion + 1);
    } else {
      calculateScore();
    }
  };

  const handlePrevious = () => {
    if (currentQuestion > 0) {
      setCurrentQuestion(currentQuestion - 1);
    }
  };

  const calculateScore = () => {
    let correct = 0;
    const total = mcqQuestions.length;
    
    mcqQuestions.forEach(question => {
      if (answers[question.id] === question.correct_answer) {
        correct++;
      }
    });

    const percentage = (correct / total) * 100;
    const score = { correct, total, percentage };
    
    setTestScore(score);
    setShowResults(true);
    setShowChatbot(true);
    onTestComplete(correct, total, answers);
  };

  const resetTest = () => {
    setCurrentQuestion(0);
    setAnswers({});
    setShowResults(false);
    setTestScore({ correct: 0, total: 0, percentage: 0 });
    setShowChatbot(false);
  };

  const getScoreMessage = () => {
    if (testScore.percentage >= 90) {
      return {
        message: "Outstanding! You've mastered this topic!",
        icon: Trophy,
        color: "text-yellow-600",
        bgColor: "bg-yellow-50",
        borderColor: "border-yellow-200"
      };
    } else if (testScore.percentage >= 80) {
      return {
        message: "Excellent work! You have a strong understanding!",
        icon: Target,
        color: "text-green-600",
        bgColor: "bg-green-50",
        borderColor: "border-green-200"
      };
    } else if (testScore.percentage >= 70) {
      return {
        message: "Good job! You're on the right track!",
        icon: ThumbsUp,
        color: "text-blue-600",
        bgColor: "bg-blue-50",
        borderColor: "border-blue-200"
      };
    } else if (testScore.percentage >= 60) {
      return {
        message: "Not bad! Keep studying and you'll improve!",
        icon: BookOpen,
        color: "text-orange-600",
        bgColor: "bg-orange-50",
        borderColor: "border-orange-200"
      };
    } else {
      return {
        message: "Don't worry! Review the material and try again!",
        icon: Heart,
        color: "text-red-600",
        bgColor: "bg-red-50",
        borderColor: "border-red-200"
      };
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case "Easy": return "bg-green-100 text-green-800";
      case "Medium": return "bg-yellow-100 text-yellow-800";
      case "Hard": return "bg-red-100 text-red-800";
      default: return "bg-gray-100 text-gray-800";
    }
  };

  if (!isOpen) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-4xl h-[90vh] p-0">
        <DialogHeader className="p-6 pb-4 border-b">
          <div className="flex items-center justify-between">
            <DialogTitle className="text-xl font-semibold">
              Image Processing Fundamentals - MCQ Test
            </DialogTitle>
            <Button variant="outline" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto p-6">
          {!showResults ? (
            <div className="space-y-6">
              {/* Progress Bar */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Question {currentQuestion + 1} of {mcqQuestions.length}</span>
                  <span>{Math.round(((currentQuestion + 1) / mcqQuestions.length) * 100)}% Complete</span>
                </div>
                <Progress value={((currentQuestion + 1) / mcqQuestions.length) * 100} className="h-2" />
              </div>

              {/* Question Card */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Badge className={getDifficultyColor(mcqQuestions[currentQuestion].difficulty)}>
                        {mcqQuestions[currentQuestion].difficulty}
                      </Badge>
                      <Badge variant="outline">
                        {mcqQuestions[currentQuestion].section}
                      </Badge>
                    </div>
                    <span className="text-sm text-muted-foreground">
                      Question {mcqQuestions[currentQuestion].id}
                    </span>
                  </div>
                  <CardTitle className="text-lg leading-relaxed">
                    {mcqQuestions[currentQuestion].question}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <RadioGroup
                    value={answers[mcqQuestions[currentQuestion].id] || ""}
                    onValueChange={handleAnswerSelect}
                    className="space-y-4"
                  >
                    {Object.entries(mcqQuestions[currentQuestion].options).map(([key, value]) => (
                      <div key={key} className="flex items-center space-x-3 p-3 rounded-lg border hover:bg-accent/50 transition-colors">
                        <RadioGroupItem value={key} id={`q${mcqQuestions[currentQuestion].id}-${key}`} />
                        <Label 
                          htmlFor={`q${mcqQuestions[currentQuestion].id}-${key}`} 
                          className="flex-1 cursor-pointer text-sm leading-relaxed"
                        >
                          <span className="font-medium mr-2">{key}.</span>
                          {value}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </CardContent>
              </Card>

              {/* Navigation */}
              <div className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={handlePrevious}
                  disabled={currentQuestion === 0}
                >
                  Previous
                </Button>
                <Button
                  onClick={handleNext}
                  disabled={!answers[mcqQuestions[currentQuestion].id]}
                >
                  {currentQuestion === mcqQuestions.length - 1 ? "Submit Test" : "Next"}
                </Button>
              </div>
            </div>
          ) : (
            /* Results Screen */
            <div className="space-y-6">
              {/* Score Display */}
              <Card className={`${getScoreMessage().bgColor} ${getScoreMessage().borderColor} border-2`}>
                <CardContent className="p-8 text-center">
                  <div className="flex justify-center mb-4">
                    <div className="relative">
                      <div className="w-24 h-24 rounded-full bg-white shadow-lg flex items-center justify-center">
                        {(() => {
                          const IconComponent = getScoreMessage().icon;
                          return <IconComponent className={`h-12 w-12 ${getScoreMessage().color}`} />;
                        })()}
                      </div>
                      {testScore.percentage >= 80 && (
                        <div className="absolute -top-2 -right-2">
                          <Sparkles className="h-6 w-6 text-yellow-500 animate-pulse" />
                        </div>
                      )}
                    </div>
                  </div>
                  
                  <h2 className={`text-2xl font-bold ${getScoreMessage().color} mb-2`}>
                    {getScoreMessage().message}
                  </h2>
                  
                  <div className="text-4xl font-bold text-primary mb-2">
                    {testScore.correct}/{testScore.total}
                  </div>
                  
                  <div className="text-lg text-muted-foreground">
                    {testScore.percentage.toFixed(1)}% Correct
                  </div>
                </CardContent>
              </Card>

              {/* Detailed Results */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <BookOpen className="h-5 w-5" />
                    <span>Detailed Results</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    {mcqQuestions.map((question, index) => {
                      const userAnswer = answers[question.id];
                      const isCorrect = userAnswer === question.correct_answer;
                      
                      return (
                        <div key={question.id} className="border rounded-lg p-4">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center space-x-2">
                              <span className="font-medium">Question {question.id}</span>
                              <Badge className={getDifficultyColor(question.difficulty)}>
                                {question.difficulty}
                              </Badge>
                            </div>
                            <div className="flex items-center space-x-2">
                              {isCorrect ? (
                                <CheckCircle className="h-5 w-5 text-green-600" />
                              ) : (
                                <XCircle className="h-5 w-5 text-red-600" />
                              )}
                              <span className={`text-sm font-medium ${isCorrect ? 'text-green-600' : 'text-red-600'}`}>
                                {isCorrect ? 'Correct' : 'Incorrect'}
                              </span>
                            </div>
                          </div>
                          
                          <p className="text-sm text-muted-foreground mb-2">{question.question}</p>
                          
                          <div className="space-y-1 text-sm">
                            <div className="flex items-center space-x-2">
                              <span className="font-medium">Your Answer:</span>
                              <span className={isCorrect ? 'text-green-600' : 'text-red-600'}>
                                {userAnswer || 'Not answered'}
                              </span>
                            </div>
                            <div className="flex items-center space-x-2">
                              <span className="font-medium">Correct Answer:</span>
                              <span className="text-green-600">{question.correct_answer}</span>
                            </div>
                          </div>
                          
                          <div className="mt-3 p-3 bg-muted rounded-lg">
                            <div className="flex items-start space-x-2">
                              <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5" />
                              <div>
                                <span className="font-medium text-sm">Explanation:</span>
                                <p className="text-sm text-muted-foreground mt-1">{question.explanation}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Action Buttons */}
              <div className="flex justify-center space-x-4">
                <Button onClick={resetTest} variant="outline">
                  <BookOpen className="h-4 w-4 mr-2" />
                  Retake Test
                </Button>
                <Button onClick={onClose}>
                  <CheckCircle className="h-4 w-4 mr-2" />
                  Close
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
      
      {/* Chatbot */}
      <Chatbot
        isOpen={showChatbot}
        onClose={() => setShowChatbot(false)}
        testScore={testScore}
        testAnswers={answers}
      />
    </Dialog>
  );
}
