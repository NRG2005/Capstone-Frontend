import { Home, BookOpen, User, Settings, Shield, Clapperboard, Scissors, ClipboardList } from "lucide-react";
import { NavLink } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const navigationItems = [
  { title: "Homepage", url: "/", icon: Home },
  { title: "My Courses", url: "/courses", icon: BookOpen },
  { title: "User Profile", url: "/profile", icon: User },
];

const toolItems = [
  { title: "AV Summary Generator", url: "/av-summary", icon: Clapperboard },
  { title: "Lecture Summarizer", url: "/lecture-summarizer", icon: Scissors },
  { title: "Assignment Generator", url: "/assignment-generator", icon: ClipboardList },
];

const adminItems = [
  { title: "Dashboard", url: "/admin", icon: Settings },
  { title: "User Management", url: "/admin/users", icon: User },
  { title: "Course Management", url: "/admin/courses", icon: BookOpen },
  { title: "System Settings", url: "/admin/settings", icon: Shield },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  const getNavClassName = ({ isActive }: { isActive: boolean }) =>
    `flex items-center w-full px-3 py-2 rounded-md transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground font-medium"
        : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    }`;

  return (
    <Sidebar className={`bg-primary ${collapsed ? "w-16" : "w-64"}`} collapsible="icon">
      <SidebarContent className="bg-primary">
        {/* Logo/Header */}
        <div className="flex items-center p-4 border-b border-primary-foreground/20">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center">
              <img 
                src="/PES_logo.png" 
                alt="PES University Logo" 
                className="w-full h-full object-contain"
              />
            </div>
            {!collapsed && (
              <div className="text-primary-foreground">
                <h2 className="font-semibold text-lg">PES University</h2>
                <p className="text-xs text-primary-foreground/70">Learning Portal</p>
              </div>
            )}
          </div>
      </div>

        <SidebarGroup className="mt-4">
          <SidebarGroupContent>
            <SidebarMenu className="space-y-2 px-3">
              {navigationItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end className={getNavClassName}>
                      <item.icon className={`h-5 w-5 ${!collapsed ? "mr-3" : ""}`} />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Teaching tools */}
        <SidebarGroup className="mt-6">
          {!collapsed && (
            <div className="px-3 mb-2">
              <h3 className="text-xs font-semibold text-primary-foreground/60 uppercase tracking-wider">
                Teaching Tools
              </h3>
            </div>
          )}
          <SidebarGroupContent>
            <SidebarMenu className="space-y-2 px-3">
              {toolItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} className={getNavClassName} title={item.title}>
                      <item.icon className={`h-5 w-5 shrink-0 ${!collapsed ? "mr-3" : ""}`} />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* Admin Section */}
        <SidebarGroup className="mt-6">
          {!collapsed && (
            <div className="px-3 mb-2">
              <h3 className="text-xs font-semibold text-primary-foreground/60 uppercase tracking-wider">
                Admin
              </h3>
            </div>
          )}
          <SidebarGroupContent>
            <SidebarMenu className="space-y-2 px-3">
              {adminItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild>
                    <NavLink to={item.url} end className={getNavClassName}>
                      <item.icon className={`h-5 w-5 ${!collapsed ? "mr-3" : ""}`} />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
