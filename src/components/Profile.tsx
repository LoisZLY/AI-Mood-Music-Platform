import { useState, useEffect } from 'react';
import { projectId } from '../utils/supabase/info';
import { User, Mail, Lock, Globe, Save } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Switch } from './ui/switch';

interface ProfileProps {
  session: any;
  userProfile: any;
  onProfileUpdate: () => void;
}

export function Profile({ session, userProfile, onProfileUpdate }: ProfileProps) {
  const [name, setName] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name || '');
      setPrivacy(userProfile.privacy || 'public');
    }
  }, [userProfile]);

  const handleSave = async () => {
    setSaving(true);
    setSuccess(false);

    try {
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-b76ad99d/profile`,
        {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${session.access_token}`
          },
          body: JSON.stringify({ name, privacy })
        }
      );

      const data = await response.json();
      if (data.profile) {
        setSuccess(true);
        onProfileUpdate();
        setTimeout(() => setSuccess(false), 3000);
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      alert('更新失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Profile Header */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="w-6 h-6 text-purple-600" />
            个人资料
          </CardTitle>
          <CardDescription>管理您的账户信息</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-center mb-6">
            <div className="w-24 h-24 bg-gradient-to-br from-purple-500 to-blue-500 rounded-full flex items-center justify-center">
              <User className="w-12 h-12 text-white" />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="name" className="flex items-center gap-2">
              <User className="w-4 h-4" />
              昵称
            </Label>
            <Input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="您的昵称"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email" className="flex items-center gap-2">
              <Mail className="w-4 h-4" />
              邮箱
            </Label>
            <Input
              id="email"
              type="email"
              value={userProfile?.email || session?.user?.email || ''}
              disabled
              className="bg-gray-50"
            />
            <p className="text-xs text-gray-500">邮箱地址不可修改</p>
          </div>

          {success && (
            <div className="bg-green-50 text-green-600 p-3 rounded-lg text-sm">
              ✓ 资料更新成功
            </div>
          )}

          <Button
            onClick={handleSave}
            disabled={saving}
            className="w-full"
          >
            <Save className="w-4 h-4 mr-2" />
            {saving ? '保存中...' : '保存更改'}
          </Button>
        </CardContent>
      </Card>

      {/* Privacy Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="w-6 h-6 text-purple-600" />
            隐私设置
          </CardTitle>
          <CardDescription>控制您的内容可见性</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div className="flex items-start gap-3">
              <Globe className="w-5 h-5 text-gray-600 mt-0.5" />
              <div>
                <p className="text-gray-900">默认专辑公开</p>
                <p className="text-sm text-gray-600">
                  新创建的专辑默认为{privacy === 'public' ? '公开' : '私密'}状态
                </p>
              </div>
            </div>
            <Switch
              checked={privacy === 'public'}
              onCheckedChange={(checked) => setPrivacy(checked ? 'public' : 'private')}
            />
          </div>

          <div className="bg-blue-50 p-4 rounded-lg">
            <p className="text-sm text-blue-800">
              💡 您可以在"我的专辑"页面单独控制每个专辑的公开/私密状态
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Account Stats */}
      <Card>
        <CardHeader>
          <CardTitle>账户统计</CardTitle>
          <CardDescription>您在平台上的活跃情况</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
              <span className="text-gray-700">会员开始时间</span>
              <span className="text-purple-600">
                {userProfile?.createdAt 
                  ? new Date(userProfile.createdAt).toLocaleDateString('zh-CN')
                  : '-'}
              </span>
            </div>
            <div className="flex justify-between items-center p-3 bg-blue-50 rounded-lg">
              <span className="text-gray-700">账户类型</span>
              <span className="text-blue-600">免费版</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Account Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-red-600">危险操作</CardTitle>
          <CardDescription>这些操作不可撤销，请谨慎使用</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="w-full text-red-600 hover:bg-red-50 hover:text-red-700">
            删除账户
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
