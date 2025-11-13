import { useState, useEffect } from 'react';
import { projectId, publicAnonKey } from '../utils/supabase/info';
import { Music, Calendar, TrendingUp, PlusCircle } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';

interface DashboardProps {
  session: any;
  onNavigateToMood: () => void;
}

export function Dashboard({ session, onNavigateToMood }: DashboardProps) {
  const [moods, setMoods] = useState<any[]>([]);
  const [albums, setAlbums] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [todayMoodSubmitted, setTodayMoodSubmitted] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      // Fetch moods
      const moodsResponse = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/moods`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );
      const moodsData = await moodsResponse.json();
      if (moodsData.moods) {
        setMoods(moodsData.moods);
        
        // Check if today's mood is submitted
        const today = new Date().toISOString().split('T')[0];
        const todayMood = moodsData.moods.find((m: any) => m.date === today);
        setTodayMoodSubmitted(!!todayMood);
      }

      // Fetch albums
      const albumsResponse = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/albums`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );
      const albumsData = await albumsResponse.json();
      if (albumsData.albums) {
        setAlbums(albumsData.albums);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const getMoodEmoji = (mood: any) => {
    return mood.emoji || '🎵';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center">
          <Music className="w-12 h-12 text-purple-600 animate-pulse mx-auto mb-4" />
          <p className="text-gray-600">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Welcome Section */}
      <div className="bg-gradient-to-r from-purple-600 to-blue-600 rounded-2xl p-8 text-white">
        <h2 className="text-2xl mb-2">欢迎回来！</h2>
        <p className="text-white/90 mb-6">
          {todayMoodSubmitted 
            ? '今天的心情已记录，继续探索更多音乐吧！' 
            : '还没有记录今天的心情，赶快记录一下吧！'}
        </p>
        {!todayMoodSubmitted && (
          <Button
            onClick={onNavigateToMood}
            className="bg-white text-purple-600 hover:bg-gray-100"
          >
            <PlusCircle className="w-4 h-4 mr-2" />
            记录今日心情
          </Button>
        )}
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              记录天数
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl text-purple-600">{moods.length}</div>
            <p className="text-xs text-gray-500 mt-1">持续记录心情</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600 flex items-center gap-2">
              <Music className="w-4 h-4" />
              专辑数量
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl text-blue-600">{albums.length}</div>
            <p className="text-xs text-gray-500 mt-1">生成的音乐专辑</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm text-gray-600 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" />
              本周心情
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl text-pink-600">
              {moods.filter(m => {
                const moodDate = new Date(m.date);
                const weekAgo = new Date();
                weekAgo.setDate(weekAgo.getDate() - 7);
                return moodDate >= weekAgo;
              }).length}
            </div>
            <p className="text-xs text-gray-500 mt-1">近7天记录</p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Moods */}
      <Card>
        <CardHeader>
          <CardTitle>最近心情</CardTitle>
          <CardDescription>查看您最近记录的心情</CardDescription>
        </CardHeader>
        <CardContent>
          {moods.length === 0 ? (
            <div className="text-center py-8 text-gray-500">
              <Music className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>还没有记录心情</p>
              <Button
                onClick={onNavigateToMood}
                variant="outline"
                className="mt-4"
              >
                开始记录
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {moods.slice(0, 5).map((mood) => (
                <div
                  key={mood.id}
                  className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors"
                >
                  <div className="text-3xl">{getMoodEmoji(mood)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <p className="text-sm text-gray-600">{mood.date}</p>
                      {mood.color && (
                        <div
                          className="w-4 h-4 rounded-full border-2 border-white shadow-sm"
                          style={{ backgroundColor: mood.color }}
                        />
                      )}
                    </div>
                    <p className="text-gray-900 truncate">{mood.text}</p>
                  </div>
                  {mood.musicParams && (
                    <div className="text-xs text-gray-500 hidden sm:block">
                      {mood.musicParams.tempo} BPM
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Albums */}
      {albums.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>最近专辑</CardTitle>
            <CardDescription>您创建的音乐专辑</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {albums.slice(0, 3).map((album) => (
                <div
                  key={album.id}
                  className="bg-gradient-to-br from-purple-100 to-blue-100 rounded-xl p-4 hover:shadow-md transition-shadow"
                >
                  <div className="flex items-center justify-between mb-3">
                    <Music className="w-8 h-8 text-purple-600" />
                    <span className="text-xs bg-white px-2 py-1 rounded-full text-gray-600">
                      {album.isPublic ? '公开' : '私密'}
                    </span>
                  </div>
                  <h3 className="text-gray-900 mb-1 line-clamp-2">
                    {album.title}
                  </h3>
                  <p className="text-xs text-gray-600">
                    {album.singles?.length || 0} 首单曲
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
