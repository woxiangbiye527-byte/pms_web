import React, { useState, useEffect, useRef } from 'react';
import { User, Lock, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { message, Input, Button, Checkbox, Modal } from 'antd';
import logoImg from '@/assets/hz-logo.png';
import { login, getCaptcha, getCurrentUser } from '@/api/authApi';
import { encryptWithRSA } from '@/utils/rsaEncrypt';

interface LoginForm {
  username: string;
  password: string;
  captcha: string;
  remember: boolean;
}

interface LoginPageProps {
  onLoginSuccess: () => void;
}

const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState<LoginForm>({
    username: '',
    password: '',
    captcha: '',
    remember: false,
  });
  const [errors, setErrors] = useState<{ username?: string; password?: string; captcha?: string }>({});

  // 验证码相关状态
  const [captchaId, setCaptchaId] = useState('');
  const [captchaImage, setCaptchaImage] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);

  // 登录按钮节流
  const loginThrottleRef = useRef(0);

  // 用户名正则：4-20位字母、数字、下划线
  const USERNAME_REGEX = /^[a-zA-Z0-9_]{4,20}$/;
  // 密码正则：6-20位
  const PASSWORD_REGEX = /^.{6,20}$/;

  // 获取验证码
  const fetchCaptcha = async () => {
    setCaptchaLoading(true);
    try {
      const response = await getCaptcha();
      if (response.data.code === 0) {
        setCaptchaId(response.data.data.captcha_id);
        setCaptchaImage(response.data.data.image);
      }
    } catch (error) {
      console.error('获取验证码失败:', error);
    } finally {
      setCaptchaLoading(false);
    }
  };

  // 页面加载时读取记住的账号密码和获取验证码
  useEffect(() => {
    const savedUsername = localStorage.getItem('remembered_username');
    const savedPassword = localStorage.getItem('remembered_password');
    if (savedUsername && savedPassword) {
      setForm(prev => ({
        ...prev,
        username: savedUsername,
        password: savedPassword,
        remember: true,
      }));
    }
    // 获取验证码
    fetchCaptcha();
  }, []);

  // 验证用户名
  const validateUsername = (value: string): string | undefined => {
    if (!value.trim()) {
      return '请输入用户名';
    }
    if (!USERNAME_REGEX.test(value)) {
      return '用户名为4-20位字母、数字或下划线';
    }
    return undefined;
  };

  // 验证密码
  const validatePassword = (value: string): string | undefined => {
    if (!value.trim()) {
      return '请输入密码';
    }
    if (!PASSWORD_REGEX.test(value)) {
      return '密码为6-20位';
    }
    return undefined;
  };

  // 验证验证码
  const validateCaptcha = (value: string): string | undefined => {
    if (!value.trim()) {
      return '请输入验证码';
    }
    if (!/^\d{4}$/.test(value)) {
      return '验证码为4位数字';
    }
    return undefined;
  };

  const handleSubmit = async () => {
    // 节流检查
    const now = Date.now();
    if (now - loginThrottleRef.current < 1000) {
      return;
    }
    loginThrottleRef.current = now;

    // 验证
    const usernameError = validateUsername(form.username);
    const passwordError = validatePassword(form.password);
    const captchaError = validateCaptcha(form.captcha);

    setErrors({ username: usernameError, password: passwordError, captcha: captchaError });

    if (usernameError || passwordError || captchaError) {
      return;
    }

    setLoading(true);
    try {
      // RSA加密密码
      const encryptedPassword = await encryptWithRSA(form.password);

      // 调用后端登录接口
      const response = await login({
        username: form.username,
        password: encryptedPassword,
        captcha_id: captchaId,
        captcha: form.captcha,
      });

      if (response.data.code === 0) {
        const { token } = response.data.data;

        // 存储 token
        localStorage.setItem('token', token);

        // 获取完整用户信息
        try {
          const userResponse = await getCurrentUser();
          if (userResponse.data.code === 0) {
            const userInfo = userResponse.data.data;
            localStorage.setItem('userInfo', JSON.stringify(userInfo));
          }
        } catch (e) {
          console.error('获取用户信息失败:', e);
        }

        // 处理记住密码
        if (form.remember) {
          localStorage.setItem('remembered_username', form.username);
          localStorage.setItem('remembered_password', form.password);
        } else {
          localStorage.removeItem('remembered_username');
          localStorage.removeItem('remembered_password');
        }

        message.success('登录成功');

        // 检查是否为纯数字密码（初始密码），弹出提醒
        if (/^\d{6}$/.test(form.password)) {
          Modal.warning({
            title: '安全提醒',
            content: '您当前使用的是初始密码（手机号后6位），为了账户安全，请尽快修改密码。',
            okText: '知道了',
          });
        }

        onLoginSuccess();
      } else {
        // 登录失败，刷新验证码
        fetchCaptcha();
        setForm(prev => ({ ...prev, captcha: '' }));
        message.error(response.data.message || '登录失败');
      }
    } catch (error: any) {
      // 登录失败，刷新验证码
      fetchCaptcha();
      setForm(prev => ({ ...prev, captcha: '' }));
      const errorMsg = error.response?.data?.message || error.message || '登录失败，请检查网络';
      message.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSubmit();
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-blue-50">
      {/* 背景装饰 */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-indigo-200 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-2000" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-70 animate-blob animation-delay-4000" />
      </div>

      {/* 登录卡片 - 向上移动30px */}
      <div className="relative z-10 w-full px-6" style={{ maxWidth: '448px', transform: 'translateY(-30px)' }}>
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl shadow-2xl shadow-indigo-200/50 p-10 border border-white/50">
          {/* Logo 和标题 */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl shadow-lg shadow-indigo-300/50 mb-4">
              <img src={logoImg} alt="Logo" className="w-10 h-10" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900">绩效管理系统</h1>
          </div>

          {/* 表单 */}
          <div className="space-y-5">
            {/* 用户名 */}
            <div>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                  <User className="w-5 h-5" />
                </div>
                <Input
                  size="large"
                  placeholder="请输入用户名"
                  value={form.username}
                  onChange={e => {
                    const value = e.target.value;
                    setForm({ ...form, username: value });
                    if (errors.username && validateUsername(value) === undefined) {
                      setErrors(prev => ({ ...prev, username: undefined }));
                    }
                  }}
                  onBlur={() => {
                    const error = validateUsername(form.username);
                    if (error) setErrors(prev => ({ ...prev, username: error }));
                  }}
                  onKeyPress={handleKeyPress}
                  status={errors.username ? 'error' : undefined}
                  className={`h-12 pl-12 rounded-xl ${errors.username ? 'border-red-400 hover:border-red-500' : 'border-gray-200 hover:border-indigo-400 focus:border-indigo-500'}`}
                  style={{ borderRadius: '12px' }}
                />
              </div>
              {errors.username && (
                <p className="text-red-500 text-xs mt-1 ml-1">{errors.username}</p>
              )}
            </div>

            {/* 密码 */}
            <div>
              <div className="relative">
                <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
                  <Lock className="w-5 h-5" />
                </div>
                <Input
                  size="large"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="请输入密码"
                  value={form.password}
                  onChange={e => {
                    const value = e.target.value;
                    setForm({ ...form, password: value });
                    if (errors.password && validatePassword(value) === undefined) {
                      setErrors(prev => ({ ...prev, password: undefined }));
                    }
                  }}
                  onBlur={() => {
                    const error = validatePassword(form.password);
                    if (error) setErrors(prev => ({ ...prev, password: error }));
                  }}
                  onKeyPress={handleKeyPress}
                  status={errors.password ? 'error' : undefined}
                  className={`h-12 pl-12 pr-12 rounded-xl ${errors.password ? 'border-red-400 hover:border-red-500' : 'border-gray-200 hover:border-indigo-400 focus:border-indigo-500'}`}
                  style={{ borderRadius: '12px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>
              {errors.password && (
                <p className="text-red-500 text-xs mt-1 ml-1">{errors.password}</p>
              )}
            </div>

            {/* 验证码 */}
            <div>
              <div className="flex gap-3">
                <div className="relative flex-1">
                  <Input
                    size="large"
                    placeholder="请输入验证码"
                    value={form.captcha}
                    onChange={e => {
                      const value = e.target.value;
                      setForm({ ...form, captcha: value });
                      if (errors.captcha && validateCaptcha(value) === undefined) {
                        setErrors(prev => ({ ...prev, captcha: undefined }));
                      }
                    }}
                    onBlur={() => {
                      const error = validateCaptcha(form.captcha);
                      if (error) setErrors(prev => ({ ...prev, captcha: error }));
                    }}
                    onKeyPress={handleKeyPress}
                    maxLength={4}
                    status={errors.captcha ? 'error' : undefined}
                    className={`h-12 rounded-xl pl-4 ${errors.captcha ? 'border-red-400 hover:border-red-500' : 'border-gray-200 hover:border-indigo-400 focus:border-indigo-500'}`}
                    style={{ borderRadius: '12px', paddingLeft: '48px' }}
                  />
                </div>
                <div
                  className="h-12 w-28 flex items-center justify-center bg-gray-100 rounded-xl cursor-pointer overflow-hidden hover:opacity-80 transition-opacity"
                  onClick={fetchCaptcha}
                  title="点击刷新验证码"
                >
                  {captchaLoading ? (
                    <RefreshCw className="w-5 h-5 text-gray-400 animate-spin" />
                  ) : captchaImage ? (
                    <img src={captchaImage} alt="验证码" className="h-full w-full object-contain" />
                  ) : (
                    <RefreshCw className="w-5 h-5 text-gray-400" />
                  )}
                </div>
              </div>
              {errors.captcha && (
                <p className="text-red-500 text-xs mt-1 ml-1">{errors.captcha}</p>
              )}
            </div>

            {/* 记住我 */}
            <div className="flex items-center">
              <Checkbox
                checked={form.remember}
                onChange={e => setForm({ ...form, remember: e.target.checked })}
                className="text-gray-600"
              >
                记住我
              </Checkbox>
            </div>

            {/* 登录按钮 */}
            <Button
              type="primary"
              size="large"
              block
              loading={loading}
              onClick={handleSubmit}
              className="h-12 rounded-xl text-base font-medium shadow-lg shadow-indigo-300/40"
              style={{
                background: 'linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%)',
                border: 'none',
                borderRadius: '12px'
              }}
            >
              登 录
            </Button>
          </div>
        </div>
      </div>

      {/* 动画样式 */}
      <style>{`
        @keyframes blob {
          0% { transform: translate(0px, 0px) scale(1); }
          33% { transform: translate(30px, -50px) scale(1.1); }
          66% { transform: translate(-20px, 20px) scale(0.9); }
          100% { transform: translate(0px, 0px) scale(1); }
        }
        .animate-blob {
          animation: blob 7s infinite;
        }
        .animation-delay-2000 {
          animation-delay: 2s;
        }
        .animation-delay-4000 {
          animation-delay: 4s;
        }
      `}</style>
    </div>
  );
};

export default LoginPage;