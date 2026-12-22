import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavigate } from "react-router-dom";
import { useState } from "react";
import ResponsibleAICourse from "./ResponsibleAI";
import InformationSecurityCourse from "./InformationSecurity";

export default function Courses() {
  const navigate = useNavigate();
  const [showResponsibleAI, setShowResponsibleAI] = useState(false);
  const [showInformationSecurity, setShowInformationSecurity] = useState(false);

  // If showing ResponsibleAI course, render it instead
  if (showResponsibleAI) {
    return <ResponsibleAICourse onBack={() => setShowResponsibleAI(false)} />;
  }

  if (showInformationSecurity) {
    return <InformationSecurityCourse onBack={() => setShowInformationSecurity(false)} />;
  }

  const enrolledCourses = [
    {
      courseCode: "CS23CV401",
      courseTitle: "Image Processing and Computer Vision",
      courseType: "CC",
      status: "Enrolled",
    },
    {
      courseCode: "CS24RA501",
      courseTitle: "Responsible AI - Robustness and Distribution Shifts",
      courseType: "CC",
      status: "Enrolled",
    },
    {
      courseCode: "CS23IS401",
      courseTitle: "Information Security",
      courseType: "CC",
      status: "Enrolled",
    }
  ];

  const subscriptions = [
    {
      courseCode: "UZ23UZ221A",
      courseTitle: "Essentials of Innovation & Entrepreneurship - I",
      courseType: "CC",
    }
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-primary">My Courses</h1>
      </div>

      {/* Semester Selection */}
      <div className="flex items-center space-x-4">
        <label className="text-sm font-medium">Select Semester</label>
        <Select defaultValue="sem-5">
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="sem-5">Sem-5</SelectItem>
            <SelectItem value="sem-4">Sem-4</SelectItem>
            <SelectItem value="sem-3">Sem-3</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Enrolled Courses */}
      <Card className="border-primary/20">
        <CardHeader className="bg-primary/5 border-b">
          <CardTitle className="text-primary">My Courses</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="text-left p-3 font-medium">Course Code</th>
                  <th className="text-left p-3 font-medium">Course Title</th>
                  <th className="text-left p-3 font-medium">Course Type</th>
                  <th className="text-left p-3 font-medium">Status</th>
                  <th className="text-left p-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {enrolledCourses.map((course, index) => (
                  <tr
                    key={course.courseCode}
                    className={`border-b hover:bg-primary/10 transition-colors ${
                      index % 2 === 1 ? "bg-primary/5" : ""
                    }`}
                  >
                    <td className="p-3 font-medium text-primary">{course.courseCode}</td>
                    <td className="p-3">{course.courseTitle}</td>
                    <td className="p-3 text-center">{course.courseType}</td>
                    <td className="p-3 text-center">
                      <span className="bg-green-100 text-green-800 px-2 py-1 rounded-full text-xs font-medium">
                        {course.status}
                      </span>
                    </td>
                    <td className="p-3">
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-primary text-primary hover:bg-primary hover:text-primary-foreground"
                        onClick={() => {
                          if (course.courseCode === "CS24RA501") {
                            setShowResponsibleAI(true);
                          } else if (course.courseCode === "CS23IS401") {
                            setShowInformationSecurity(true);
                          } else {
                            navigate(`/course/${course.courseCode}`);
                          }
                        }}
                      >
                        View Course
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Subscriptions */}
      <Card className="border-primary/20">
        <CardHeader className="bg-primary/5 border-b">
          <CardTitle className="text-primary">My Subscriptions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-primary text-primary-foreground">
                  <th className="text-left p-3 font-medium">Course Code</th>
                  <th className="text-left p-3 font-medium">Course Title</th>
                  <th className="text-left p-3 font-medium">Course Type</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((course, index) => (
                  <tr
                    key={course.courseCode}
                    className={`border-b hover:bg-primary/10 transition-colors ${
                      index % 2 === 1 ? "bg-primary/5" : ""
                    }`}
                  >
                    <td className="p-3 font-medium text-primary">{course.courseCode}</td>
                    <td className="p-3">{course.courseTitle}</td>
                    <td className="p-3 text-center">{course.courseType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}