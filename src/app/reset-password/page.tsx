// src/app/reset-password/page.tsx
'use client';

import React, { useState, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Loader2, ShieldAlert, CheckCircle2, KeyRound } from 'lucide-react';
import { authApi } from '@/lib/api/client';
import { useToast } from '@/lib/context/toast-context';
import { resetPasswordSchema, ResetPasswordFormData } from '@/lib/validations/auth-schema';
import { PasswordInput } from '@/components/ui/password-input';
import { PasswordStrengthMeter } from '@/components/common/password-strength-meter';

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const { success, error: toastError } = useToast();

  const [serverError, setServerError] = useState<string | null>(null);
  const [isExpiredOrInvalid, setIsExpiredOrInvalid] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  });

  const newPasswordValue = watch('newPassword') || '';
  const confirmPasswordValue = watch('confirmPassword') || '';

  const onSubmit = async (data: ResetPasswordFormData) => {
    setServerError(null);
    setIsExpiredOrInvalid(false);

    if (!token) {
      setServerError('Reset token is missing from the link.');
      setIsExpiredOrInvalid(true);
      return;
    }

    try {
      const res = await authApi.resetPasswordByLink(token, data.newPassword);
      success(res.message || 'Password reset successfully. Please log in.');
      setIsCompleted(true);
      setTimeout(() => {
        router.push('/login');
      }, 1500);
    } catch (err: unknown) {
      const axiosErr = err as {
        response?: {
          status?: number;
          data?: { message?: string; error?: { path: string; message: string }[] };
        };
      };
      const status = axiosErr?.response?.status;
      const msg =
        axiosErr?.response?.data?.error?.[0]?.message ||
        axiosErr?.response?.data?.message ||
        'Failed to reset password.';

      setServerError(msg);
      if (status === 400) {
        setIsExpiredOrInvalid(true);
      }
      toastError(msg);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F5] flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#EDE4E1] shadow-sm p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="relative w-9 h-11 shrink-0">
            <Image src="/logo.png" alt="Refrigerator Logo" fill sizes="44px" className="object-contain" priority />
          </div>
          <div>
            <h1 className="font-impact text-xl text-[#231817] tracking-wider leading-none">
              REFRIGERATOR
            </h1>
            <p className="text-xs text-[#786665] font-medium mt-1">Reset Admin Password</p>
          </div>
        </div>

        {isCompleted ? (
          <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h2 className="text-base font-bold text-[#231817]">Password Updated</h2>
            <p className="text-xs text-[#786665]">
              Your password has been reset and all previous sessions were signed out. Redirecting to login...
            </p>
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-4 py-2 rounded-xl bg-[#FF644E] text-white text-xs font-semibold"
            >
              Go to Sign In
            </Link>
          </div>
        ) : !token || isExpiredOrInvalid ? (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 space-y-1">
                <p className="font-bold">Reset Link Invalid or Expired</p>
                <p>
                  {serverError ||
                    'This password reset link is missing, invalid, already used, or has expired.'}
                </p>
              </div>
            </div>

            <Link
              href="/login"
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              Request a New Link
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <p className="text-xs text-[#786665]">
              Enter a new password for your Super Admin account (8–128 characters).
            </p>

            {serverError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {serverError}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#231817] mb-1.5">New Password</label>
              <PasswordInput
                {...register('newPassword')}
                placeholder="••••••••"
                hasError={Boolean(errors.newPassword)}
              />
              {errors.newPassword && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.newPassword.message}</p>
              )}
            </div>

            <PasswordStrengthMeter password={newPasswordValue} confirmPassword={confirmPasswordValue} />

            <div>
              <label className="block text-xs font-bold text-[#231817] mb-1.5">Confirm Password</label>
              <PasswordInput
                {...register('confirmPassword')}
                placeholder="••••••••"
                hasError={Boolean(errors.confirmPassword)}
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-rose-600 mt-1">{errors.confirmPassword.message}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-2.5 px-4 rounded-xl bg-[#FF644E] hover:bg-[#F04730] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Save New Password
            </button>

            <div className="text-center pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#786665] hover:text-[#231817]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAF7F5] flex items-center justify-center text-xs text-[#786665]">
          Loading...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
