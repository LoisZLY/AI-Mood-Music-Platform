import { useState, useEffect } from 'react';
import { projectId } from '../utils/supabase/info';
import { Music, Lock, Globe, Plus, Calendar } from 'lucide-react';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Label } from './ui/label';
import { Input } from './ui/input';

interface AlbumGalleryProps {
  session: any;
}

export function AlbumGallery({ session }: AlbumGalleryProps) {
  const [albums, setAlbums] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingWeekly, setGeneratingWeekly] = useState(false);
  const [generatingMonthly, setGeneratingMonthly] = useState(false);
  const [weeklyDialogOpen, setWeeklyDialogOpen] = useState(false);
  const [monthlyDialogOpen, setMonthlyDialogOpen] = useState(false);
  const [selectedWeekStart, setSelectedWeekStart] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [albumTitle, setAlbumTitle] = useState('');

  useEffect(() => {
    fetchAlbums();
  }, []);

  const fetchAlbums = async () => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/albums`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );
      const data = await response.json();
      if (data.albums) {
        setAlbums(data.albums);
      }
    } catch (error) {
      console.error('Error fetching albums:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateWeeklySingle = async () => {
    if (!selectedWeekStart) return;

    setGeneratingWeekly(true);
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/weekly-single`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({ weekStart: selectedWeekStart })
        }
      );

      const data = await response.json();
      if (data.error) {
        alert(data.error);
      } else {
        await fetchAlbums();
        setWeeklyDialogOpen(false);
        setSelectedWeekStart('');
      }
    } catch (error) {
      console.error('Error generating weekly single:', error);
      alert('生成失败，请重试');
    } finally {
      setGeneratingWeekly(false);
    }
  };

  const generateMonthlyAlbum = async () => {
    setGeneratingMonthly(true);
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/monthly-album`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({
            month: selectedMonth,
            year: selectedYear,
            title: albumTitle
          })
        }
      );

      const data = await response.json();
      if (data.error) {
        alert(data.error);
      } else {
        await fetchAlbums();
        setMonthlyDialogOpen(false);
        setAlbumTitle('');
      }
    } catch (error) {
      console.error('Error generating monthly album:', error);
      alert('生成失败，请重试');
    } finally {
      setGeneratingMonthly(false);
    }
  };

  const togglePrivacy = async (albumId: string) => {
    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/album/${albumId}/privacy`,
        {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        }
      );

      const data = await response.json();
      if (data.album) {
        setAlbums(albums.map(a => a.id === albumId ? data.album : a));
      }
    } catch (error) {
      console.error('Error toggling privacy:', error);
    }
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
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl text-gray-900">我的专辑</h2>
          <p className="text-gray-600">管理您的音乐作品集</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={weeklyDialogOpen} onOpenChange={setWeeklyDialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline" className="flex items-center gap-2">
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">生成周单曲</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>生成周单曲</DialogTitle>
                <DialogDescription>
                  选择一周的开始日期，系统将整合该周的心情记录生成单曲
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="weekStart">选择周一日期</Label>
                  <Input
                    id="weekStart"
                    type="date"
                    value={selectedWeekStart}
                    onChange={(e) => setSelectedWeekStart(e.target.value)}
                  />
                </div>
                <Button
                  onClick={generateWeeklySingle}
                  disabled={!selectedWeekStart || generatingWeekly}
                  className="w-full"
                >
                  {generatingWeekly ? '生成中...' : '生成单曲'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={monthlyDialogOpen} onOpenChange={setMonthlyDialogOpen}>
            <DialogTrigger asChild>
              <Button className="flex items-center gap-2">
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">生成月专辑</span>
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>生成月专辑</DialogTitle>
                <DialogDescription>
                  选择月份，系统将整合该月的周单曲生成专辑
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="albumTitle">专辑名称</Label>
                  <Input
                    id="albumTitle"
                    type="text"
                    value={albumTitle}
                    onChange={(e) => setAlbumTitle(e.target.value)}
                    placeholder="留空则自动生成"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="year">年份</Label>
                    <Input
                      id="year"
                      type="number"
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                      min="2020"
                      max="2030"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="month">月份</Label>
                    <Input
                      id="month"
                      type="number"
                      value={selectedMonth + 1}
                      onChange={(e) => setSelectedMonth(parseInt(e.target.value) - 1)}
                      min="1"
                      max="12"
                    />
                  </div>
                </div>
                <Button
                  onClick={generateMonthlyAlbum}
                  disabled={generatingMonthly}
                  className="w-full"
                >
                  {generatingMonthly ? '生成中...' : '生成专辑'}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Albums Grid */}
      {albums.length === 0 ? (
        <Card>
          <CardContent className="text-center py-12">
            <Music className="w-16 h-16 mx-auto mb-4 text-gray-400" />
            <h3 className="text-gray-900 mb-2">还没有专辑</h3>
            <p className="text-gray-600 mb-4">
              记录至少7天心情后，您可以生成第一个周单曲
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {albums.map((album) => (
            <Card key={album.id} className="hover:shadow-lg transition-shadow">
              <CardHeader>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <CardTitle className="line-clamp-2">{album.title}</CardTitle>
                    <CardDescription className="flex items-center gap-2 mt-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(album.createdAt).toLocaleDateString('zh-CN')}
                    </CardDescription>
                  </div>
                  <button
                    onClick={() => togglePrivacy(album.id)}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                    title={album.isPublic ? '点击设为私密' : '点击设为公开'}
                  >
                    {album.isPublic ? (
                      <Globe className="w-5 h-5 text-blue-600" />
                    ) : (
                      <Lock className="w-5 h-5 text-gray-400" />
                    )}
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-gradient-to-br from-purple-100 to-blue-100 rounded-lg p-6 flex items-center justify-center">
                  <Music className="w-16 h-16 text-purple-600" />
                </div>
                
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">类型</span>
                    <span className="text-gray-900">
                      {album.type === 'weekly' ? '周单曲' : '月专辑'}
                    </span>
                  </div>
                  {album.singles && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">单曲数</span>
                      <span className="text-gray-900">{album.singles.length}</span>
                    </div>
                  )}
                  {album.moods && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">心情记录</span>
                      <span className="text-gray-900">{album.moods.length}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-gray-600">点赞数</span>
                    <span className="text-gray-900">{album.likes || 0}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
