import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bell, Calendar, BookOpen, GraduationCap, TrendingUp, Award, Users, Zap, Clapperboard, Scissors, ClipboardList, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

const teachingTools = [
  { title: "AV Summary Generator", to: "/av-summary", icon: Clapperboard,
    description: "Turn notes, slides or a topic into a narrated lecture video — spoken in the teacher's own voice." },
  { title: "Lecture Summarizer", to: "/lecture-summarizer", icon: Scissors,
    description: "Clean a lecture recording (attendance, scolding, dead air), get a transcript and 7–15 minute topics." },
  { title: "Assignment Generator", to: "/assignment-generator", icon: ClipboardList,
    description: "Bias-checked, LLM-resistant assignments with solutions, refinement and exports." },
];

export default function Homepage() {
  const announcements = [
    {
      title: "10th Annual Convocation",
      date: "31-August-2025",
      description: "Perseverance, Excellence, Service - Join us for our milestone convocation ceremony",
      icon: GraduationCap,
    },
    {
      title: "From Research to Riyaz",
      date: "03-September-2025", 
      description: "Building a Global AI Product From University Lab",
      icon: TrendingUp,
    },
    {
      title: "The Asian Parliamentary Debate, 2025",
      date: "10-September-2025",
      description: "International debating championship hosted by International Cell",
      icon: Users,
    },
    {
      title: "Algomania 2.0 - Competitive Coding Event",
      date: "15-March-2025",
      description: "10-hour coding marathon by Encode AI - Prize Pool available",
      icon: Zap,
    },
  ];

  const upcomingEvents = [
    {
      title: "AATMATRISHA 2025",
      date: "March 2025",
      description: "Bangalore's Biggest Annual Techno-Cultural Festival",
      attendees: "20,000+ expected",
    },
    {
      title: "Smart India Hackathon",
      date: "February 2025", 
      description: "National level hackathon for innovative solutions",
      attendees: "500+ participants",
    },
    {
      title: "Research Symposium",
      date: "April 2025",
      description: "Annual research presentations and innovations showcase",
      attendees: "1,000+ researchers",
    },
  ];

  return (
    <div className="p-6 space-y-6">
      {/* Welcome Section with PES University Information */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-2xl text-primary">Welcome to PES University Portal</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <p className="text-muted-foreground">
                Founded in 1965 by Professor M.R. Doreswamy, PES University is one of India's leading 
                private universities located in Bangalore. Our motto "Perseverance, Excellence, Service" 
                continues to guide our educational mission.
              </p>
              <p className="text-muted-foreground">
                Access your courses, assignments, and university announcements all in one place.
                Stay connected with your academic journey at PES University.
              </p>
            </div>
            
            {/* University Stats */}
            <div className="grid grid-cols-2 gap-4 mt-6">
              <div className="bg-gradient-to-r from-primary/10 to-primary/5 p-4 rounded-lg">
                <div className="flex items-center space-x-2">
                  <Award className="h-5 w-5 text-primary" />
                  <div>
                    <p className="text-sm font-medium">Established</p>
                    <p className="text-lg font-bold text-primary">1965</p>
                  </div>
                </div>
              </div>
              <div className="bg-gradient-to-r from-secondary/10 to-secondary/5 p-4 rounded-lg">
                <div className="flex items-center space-x-2">
                  <Users className="h-5 w-5 text-secondary-foreground" />
                  <div>
                    <p className="text-sm font-medium">Students</p>
                    <p className="text-lg font-bold text-secondary-foreground">15,000+</p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Quick Stats */}
        <div className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <BookOpen className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-primary">1</p>
                  <p className="text-sm text-muted-foreground">Active Courses</p>
                </div>
              </div>
            </CardContent>
          </Card>
          
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-accent/50 rounded-lg">
                  <Calendar className="h-5 w-5 text-accent-foreground" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-primary">4</p>
                  <p className="text-sm text-muted-foreground">Upcoming Events</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Teaching tools */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Zap className="h-5 w-5" />
            <span>Teaching Tools</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {teachingTools.map((tool) => (
              <Link key={tool.to} to={tool.to} className="group">
                <Card className="h-full border-l-4 border-l-primary transition-shadow group-hover:shadow-md">
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-2 mb-2">
                      <tool.icon className="h-4 w-4 text-primary" />
                      <h4 className="font-semibold text-foreground">{tool.title}</h4>
                    </div>
                    <p className="text-sm text-muted-foreground mb-3">{tool.description}</p>
                    <span className="inline-flex items-center text-xs font-medium text-primary">
                      Open <ArrowRight className="h-3 w-3 ml-1 transition-transform group-hover:translate-x-1" />
                    </span>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Upcoming Events */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Calendar className="h-5 w-5" />
            <span>Upcoming Events</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {upcomingEvents.map((event, index) => (
              <Card key={index} className="border-l-4 border-l-primary">
                <CardContent className="p-4">
                  <h4 className="font-semibold text-foreground mb-2">{event.title}</h4>
                  <p className="text-sm text-muted-foreground mb-2">{event.description}</p>
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-medium text-primary">{event.date}</span>
                    <span className="text-xs text-muted-foreground">{event.attendees}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Announcements */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Bell className="h-5 w-5" />
            <span>Latest Announcements</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {announcements.map((announcement, index) => (
              <div
                key={index}
                className="flex items-start space-x-4 p-4 border border-border rounded-lg hover:bg-accent/30 transition-colors"
              >
                <div className="p-2 bg-primary/10 rounded-full">
                  <announcement.icon className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-foreground">{announcement.title}</h4>
                  <p className="text-sm text-muted-foreground mt-1">{announcement.description}</p>
                  <p className="text-xs text-muted-foreground mt-2">Date: {announcement.date}</p>
                </div>
                <Button variant="ghost" size="sm">
                  View Details
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}