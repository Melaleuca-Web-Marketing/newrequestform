"use client";

import { CircleUserRound, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { DEPARTMENTS, type DepartmentId } from "@/lib/userPreferences";
import { useUserProfilePreferences } from "@/lib/useUserProfilePreferences";

export function UserProfileMenu() {
  const { profile, updateProfile } = useUserProfilePreferences();
  const { theme, setTheme } = useTheme();
  const triggerLabel = profile.name.trim() || "Profile";
  const selectedTheme = theme ?? "system";

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <CircleUserRound className="h-4 w-4" />
          <span className="hidden max-w-28 truncate sm:inline">{triggerLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold">User Profile</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Preferences are saved in this browser.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              value={profile.name}
              onChange={(event) => updateProfile({ name: event.target.value })}
              placeholder="Jane Doe"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-email">Email</Label>
            <Input
              id="profile-email"
              type="email"
              value={profile.email}
              onChange={(event) => updateProfile({ email: event.target.value })}
              placeholder="jane@melaleuca.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="profile-department">Department</Label>
            <Select
              value={profile.department}
              onValueChange={(value) =>
                updateProfile({ department: value as DepartmentId })
              }
            >
              <SelectTrigger id="profile-department" className="w-full">
                <SelectValue placeholder="Select a department..." />
              </SelectTrigger>
              <SelectContent>
                {DEPARTMENTS.map((department) => (
                  <SelectItem key={department.id} value={department.id}>
                    {department.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {profile.department && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-0 text-xs text-muted-foreground hover:bg-transparent hover:text-foreground"
                onClick={() => updateProfile({ department: "" })}
              >
                Show all work item types
              </Button>
            )}
          </div>

          <Separator />

          <div className="space-y-2">
            <Label htmlFor="profile-theme">Theme</Label>
            <Select
              value={selectedTheme}
              onValueChange={(value) => setTheme(value)}
            >
              <SelectTrigger id="profile-theme" className="w-full">
                <SelectValue placeholder="Select a theme..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">
                  <span className="flex items-center gap-2">
                    <Sun className="h-4 w-4" />
                    Light
                  </span>
                </SelectItem>
                <SelectItem value="dark">
                  <span className="flex items-center gap-2">
                    <Moon className="h-4 w-4" />
                    Dark
                  </span>
                </SelectItem>
                <SelectItem value="system">
                  <span className="flex items-center gap-2">
                    <Monitor className="h-4 w-4" />
                    System
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
