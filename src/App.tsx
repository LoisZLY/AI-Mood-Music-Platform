import { useState, useEffect } from "react";
import { supabase } from "./utils/supabase/client";
import {
  projectId,
  publicAnonKey,
} from "./utils/supabase/info";
import { AuthPage } from "./components/AuthPage";
import { Dashboard } from "./components/Dashboard";
import { MoodInput } from "./components/MoodInput";
import { AlbumGallery } from "./components/AlbumGallery";
import { PublicFeed } from "./components/PublicFeed";
import { Profile } from "./components/Profile";
import { Music, Home, Globe, User, LogOut } from "lucide-react";

export default function App() {
  const [currentPage, setCurrentPage] = useState<
    "dashboard" | "mood" | "albums" | "public" | "profile"
  >("dashboard");
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [userProfile, setUserProfile] = useState<any>(null);

  useEffect(() => {
    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        fetchUserProfile(session.user.id);
      }
      setLoading(false);
    });

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      if (session) {
        fetchUserProfile(session.user.id);
      } else {
        setUserProfile(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserProfile = async (userId: string) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/profile/${userId}`,
        {
          headers: {
            Authorization: `Bearer ${publicAnonKey}`,
          },
        },
      );
      const data = await response.json();
      if (data.profile) {
        setUserProfile(data.profile);
      }
    } catch (error) {
      console.error("Error fetching user profile:", error);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUserProfile(null);
    setCurrentPage("dashboard");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-purple-50 to-blue-50">
        <div className="text-center">
          <Music className="w-16 h-16 text-purple-600 animate-pulse mx-auto mb-4" />
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return <AuthPage />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 via-blue-50 to-pink-50">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-sm shadow-sm sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-br from-purple-500 to-blue-500 p-2 rounded-xl">
              <Music className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-gray-900">
                心情音乐
              </h1>
              <p className="text-sm text-gray-600">
                每日心情，化作旋律
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-700 hidden sm:inline">
              {userProfile?.name || "用户"}
            </span>
            <button
              onClick={handleSignOut}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              title="退出登录"
            >
              <LogOut className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>
      </header>

      {/* Navigation */}
      <nav className="bg-white/60 backdrop-blur-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto">
            {[
              { id: "dashboard", label: "主页", icon: Home },
              { id: "mood", label: "记录心情", icon: Music },
              { id: "albums", label: "我的专辑", icon: Music },
              { id: "public", label: "发现", icon: Globe },
              { id: "profile", label: "个人中心", icon: User },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentPage(item.id as any)}
                  className={`flex items-center gap-2 px-4 py-3 border-b-2 transition-colors whitespace-nowrap ${
                    currentPage === item.id
                      ? "border-purple-500 text-purple-600"
                      : "border-transparent text-gray-600 hover:text-gray-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="text-sm">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8">
        {currentPage === "dashboard" && (
          <Dashboard
            session={session}
            onNavigateToMood={() => setCurrentPage("mood")}
          />
        )}
        {currentPage === "mood" && (
          <MoodInput session={session} />
        )}
        {currentPage === "albums" && (
          <AlbumGallery session={session} />
        )}
        {currentPage === "public" && (
          <PublicFeed session={session} />
        )}
        {currentPage === "profile" && (
          <Profile
            session={session}
            userProfile={userProfile}
            onProfileUpdate={() =>
              fetchUserProfile(session.user.id)
            }
          />
        )}
      </main>
    </div>
  );
}