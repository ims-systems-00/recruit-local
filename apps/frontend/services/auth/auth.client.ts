'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { signIn, useSession, signOut } from 'next-auth/react';
import { markSignOut } from '@/lib/auth/sign-out-intent';
import { loginSchema, LoginSchema } from '@/app/(auth)/login/login.schema';
import { toast } from 'sonner';
import {
  SignupFormValues,
  signupSchema,
} from '@/app/(auth)/sign-up/signup.schema';
import {
  changePassword,
  forgotPassword,
  registerUser,
  registrationVerificationToken,
  resendVerificationLink,
} from './auth.server';
import { markLoginWelcome } from '@/components/ai-chat/page-intros';

const AUTH_ERROR_MAP: Record<string, string> = {
  CredentialsSignin: 'Invalid email or password',
  INVALID_CREDENTIALS: 'Invalid email or password',
  INVALID_INPUT: 'Please enter email and password',
  SERVICE_UNAVAILABLE:
    "We can't reach the server right now. Please try again in a moment.",
};

async function loginWithCredentials(email: string, password: string) {
  const res = await signIn('credentials', {
    email,
    password,
    redirect: false,
  });

  if (!res) {
    throw new Error('Something went wrong. Please try again.');
  }

  if (res.error) {
    throw new Error(
      AUTH_ERROR_MAP[res.error] ?? 'Login failed. Please try again.',
    );
  }

  return res;
}

export function useLogin() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginSchema>({
    resolver: yupResolver(loginSchema),
  });

  const mutation = useMutation({
    mutationFn: (payload: LoginSchema) =>
      loginWithCredentials(payload.email, payload.password),

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', session?.user?._id] });
      toast.success('Logged in successfully');
      // Alice says "welcome back" on the page this login lands on.
      markLoginWelcome();
      const redirect = searchParams.get('redirect');
      if (redirect) {
        router.push(
          `/system-preparation?redirect=${encodeURIComponent(redirect)}`,
        );
      } else {
        router.push('/system-preparation');
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Invalid email or password');
    },
  });

  const onSubmit = handleSubmit((data) => {
    mutation.mutate(data);
  });

  const togglePassword = () => setShowPassword((prev) => !prev);

  return {
    register,
    onSubmit,
    errors,
    isLoading: mutation.isPending,
    showPassword,
    togglePassword,
  };
}

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async () => {
      markSignOut();
      const res = await signOut({
        redirect: false,
        callbackUrl: '/login',
      });

      return res;
    },
    onSuccess: () => {
      toast.success('Logged out successfully');
      queryClient.clear();
      router.push('/login');
    },
    onError: () => {
      toast.error('Failed to logout. Please try again.');
    },
  });

  return {
    logout: mutation.mutate,
    isLoading: mutation.isPending,
  };
}

export function useSignup() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const { data: session } = useSession();
  const form = useForm<SignupFormValues>({
    resolver: yupResolver(signupSchema),
  });

  const mutation = useMutation({
    mutationFn: registerUser,

    onSuccess: async (res, variables) => {
      if (!res.success) {
        toast.error(res.message);
        return;
      }

      try {
        await loginWithCredentials(variables.email, variables.password);

        toast.success(res.data.message);
        form.reset();
        await queryClient.invalidateQueries({
          queryKey: ['user', session?.user?._id],
        });
        router.push('/accounts/verify-email');
      } catch {
        toast.success('Account created successfully');
        router.push('/login');
      }
    },
    onError: () => {
      toast.error('Something went wrong. Please try again.');
    },
  });

  return {
    // react-hook-form
    ...form,
    onSubmit: form.handleSubmit((data) => mutation.mutate(data)),

    // password toggle
    showPassword,
    togglePassword: () => setShowPassword((p) => !p),

    // react-query state
    isSubmitting: mutation.isPending,
    isError: mutation.isError,
  };
}

export function useResendVerificationLink() {
  const { data: session } = useSession();

  const mutation = useMutation({
    mutationFn: async () => {
      const res = await resendVerificationLink(session?.user.email || '');
      if (!res.success) {
        toast.error(res.message);
        return;
      }

      toast.success(res.data.message);
    },
    onError: (err) => {
      toast.error('Something went wrong. Please try again.');
    },
  });

  return {
    resend: mutation.mutate,
    isLoading: mutation.isPending,
  };
}

export function useRegistrationVerificationToken() {
  const { update } = useSession();
  const router = useRouter();

  const mutation = useMutation({
    mutationFn: async (token: string) => {
      if (!token) {
        throw new Error('Verification token is missing');
      }

      const res = await registrationVerificationToken(token);

      if (!res.success) {
        throw new Error(res.message);
      }

      await update({
        user: {
          emailVerificationStatus: res.data.user.emailVerificationStatus,
          type: res.data.user.type,
        },
      });

      return res.data;
    },
    onSuccess: (data) => {
      toast.success(data.message);
      router.push('/system-preparation');
    },
    onError: (error: any) => {
      toast.error(error.message || 'Something went wrong. Please try again.');
    },
  });

  return {
    verify: mutation.mutate,
    isLoading: mutation.isPending,
  };
}

export function useForgotPassword() {
  const mutation = useMutation({
    mutationFn: async (email: string) => {
      const res = await forgotPassword(email);
      if (!res.success) {
        toast.error(res.message);
        return;
      }

      toast.success(res.data.message);
    },
    onError: (err) => {
      toast.error('Failed to send recovery link. Please try again.');
    },
  });

  return {
    forgotPassword: mutation.mutate,
    isLoading: mutation.isPending,
  };
}

export function useChangePassword() {
  const router = useRouter();
  const mutation = useMutation({
    mutationFn: async ({
      password,
      recovery_token,
    }: {
      password: string;
      recovery_token: string;
    }) => {
      const res = await changePassword(password, recovery_token);
      if (!res.success) {
        toast.error(res.message);
        return;
      }

      toast.success(res.data.message);
      router.push('/login');
    },
    onError: (err) => {
      toast.error('Failed to change password. Please try again.');
    },
  });

  return {
    changePassword: mutation.mutate,
    isLoading: mutation.isPending,
  };
}
