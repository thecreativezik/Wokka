import React from 'react';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export default async function TaskerDashboard() {
  const supabase = createServerComponentClient({ cookies });

  const { data: { user }, error: userError } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect('/auth/login');
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .single();

  if (profileError) {
    console.error('Error fetching tasker profile:', profileError);
    redirect('/error');
  }

  if (!profile?.user_type || !profile?.full_name) {
    redirect('/auth/complete-profile');
  }

  if (profile?.user_type !== 'TASKER') {
    redirect('/worker/dashboard');
  }

  const { data: bookings, error: bookingsError } = await supabase
    .from('bookings')
    .select('*, worker:worker_id(full_name, workers_details(location_area))')
    .eq('tasker_id', user.id)
    .order('created_at', { ascending: false });

  if (bookingsError) {
    console.error('Error fetching tasker bookings:', bookingsError);
  }

  async function notifyWorker(booking: any, status: string) {
    if (booking.worker?.email) {
      let subject = '';
      let html = '';
      if (status === 'CANCELLED') {
        subject = 'A booking was cancelled';
        html = `<p>Hello,</p><p>The booking for "${booking.task_description}" was cancelled by the tasker.</p>`;
      }
      if (subject && html) {
        console.log('Attempting to send email notification to worker:', booking.worker.email);
        const response = await fetch(`http://localhost:${process.env.PORT ?? 3000}/api/booking-email`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to: booking.worker.email, subject, html }),
        });
        if (!response.ok) {
          console.error('Failed to send email:', response.status, response.statusText);
        }
      }
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <main className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-gray-900">Tasker Dashboard</h1>
          <div className="mt-6">
            <div className="bg-white shadow rounded-lg p-6 mb-8">
              <h2 className="text-xl font-semibold text-gray-900">Welcome, {profile.full_name}!</h2>
              <p className="mt-2 text-gray-600">Find and book workers for your tasks.</p>
            </div>
            <div className="bg-white shadow rounded-lg p-6">
              <h2 className="text-lg font-semibold mb-4">Your Bookings</h2>
              {bookings && bookings.length > 0 ? (
                <div className="space-y-4">
                  {bookings.map((booking: any) => (
                    <div key={booking.id} className="border rounded p-4 flex flex-col md:flex-row md:items-center md:justify-between">
                      <div>
                        <div className="font-bold">Worker: {booking.worker?.full_name}</div>
                        <div className="text-sm text-gray-600">Location: {booking.worker?.workers_details?.location_area}</div>
                        <div className="text-sm">Task: {booking.task_description}</div>
                        <div className="text-sm">Time: {new Date(booking.booking_time).toLocaleString()}</div>
                        <div className="text-sm">Status: <span className="font-semibold">{booking.status}</span></div>
                      </div>
                      {booking.status !== 'COMPLETED' && booking.status !== 'CANCELLED' && (
                        <form
                          action={async () => {
                            'use server';
                            await supabase
                              .from('bookings')
                              .update({ status: 'CANCELLED' })
                              .eq('id', booking.id);
                            await notifyWorker(booking, 'CANCELLED');
                          }}
                        >
                          <button type="submit" className="mt-4 md:mt-0 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">Cancel</button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div>No bookings found.</div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
} 