"use client";
import React, { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { supabase } from '../../../../lib/supabase/client';

export default function BookWorkerPage() {
  const router = useRouter();
  const params = useParams();
  const workerId = params?.id as string;

  const [taskDescription, setTaskDescription] = useState('');
  const [taskLocation, setTaskLocation] = useState('');
  const [bookingTime, setBookingTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(false);

    // Get current user (tasker)
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      setError('You must be logged in to book a worker.');
      setLoading(false);
      return;
    }

    // Insert booking
    const { error: bookingError } = await supabase.from('bookings').insert([
      {
        tasker_id: user.id,
        worker_id: workerId,
        task_description: taskDescription,
        task_location: taskLocation,
        booking_time: bookingTime,
        status: 'PENDING_APPROVAL',
      },
    ]);

    if (bookingError) {
      setError(bookingError.message);
    } else {
      // Fetch worker's email
      const { data: workerProfile } = await supabase
        .from('profiles')
        .select('email, full_name')
        .eq('id', workerId)
        .single();
      if (workerProfile?.email) {
        await fetch('/api/booking-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: workerProfile.email,
            subject: 'New Booking Request',
            html: `<p>Hello ${workerProfile.full_name},</p><p>You have a new booking request. Please log in to your Wokka dashboard to review and respond.</p>`,
          }),
        });
      }
      setSuccess(true);
      setTimeout(() => {
        router.push('/tasker/dashboard');
      }, 1500);
    }
    setLoading(false);
  };

  return (
    <div className="max-w-md mx-auto py-10 px-4">
      <h1 className="text-2xl font-bold mb-4">Book Worker</h1>
      <form onSubmit={handleSubmit} className="bg-white p-6 rounded shadow space-y-4">
        <div>
          <label className="block text-sm font-medium">Task Description</label>
          <textarea
            value={taskDescription}
            onChange={e => setTaskDescription(e.target.value)}
            required
            className="mt-1 block w-full rounded border-gray-300 shadow-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Task Location</label>
          <input
            type="text"
            value={taskLocation}
            onChange={e => setTaskLocation(e.target.value)}
            required
            className="mt-1 block w-full rounded border-gray-300 shadow-sm"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">Preferred Date & Time</label>
          <input
            type="datetime-local"
            value={bookingTime}
            onChange={e => setBookingTime(e.target.value)}
            required
            className="mt-1 block w-full rounded border-gray-300 shadow-sm"
          />
        </div>
        {error && <div className="text-red-500 text-sm">{error}</div>}
        {success && <div className="text-green-600 text-sm">Booking submitted!</div>}
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2 px-4 bg-indigo-600 text-white rounded hover:bg-indigo-700"
        >
          {loading ? 'Booking...' : 'Book Worker'}
        </button>
      </form>
    </div>
  );
} 