import { cookies } from 'next/headers';
import { createServerComponentClient } from '@supabase/auth-helpers-nextjs';
import { notFound, redirect } from 'next/navigation';

interface Params {
  params: { id: string };
}

export default async function BookingDetailPage({ params }: Params) {
  const supabase = createServerComponentClient({ cookies });
  const { id } = params;

  // Get current session
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) redirect('/auth/login');

  // Fetch booking
  const { data: booking, error } = await supabase
    .from('bookings')
    .select(`*, tasker:tasker_id(full_name), worker:worker_id(full_name)`) // add more fields as needed
    .eq('id', id)
    .single();
  if (!booking || error) return notFound();

  // Determine if current user is tasker or worker
  const isTasker = booking.tasker_id === session.user.id;
  const isWorker = booking.worker_id === session.user.id;

  // Actions (server actions for status changes)
  // (In a real app, these would be moved to API routes or server actions)

  return (
    <div className="max-w-2xl mx-auto py-10 px-4">
      <div className="bg-white p-6 rounded shadow">
        <h1 className="text-2xl font-bold mb-2">Booking Details</h1>
        <div className="mb-2">Tasker: {booking.tasker?.full_name}</div>
        <div className="mb-2">Worker: {booking.worker?.full_name}</div>
        <div className="mb-2">Task: {booking.task_description}</div>
        <div className="mb-2">Location: {booking.task_location}</div>
        <div className="mb-2">Time: {new Date(booking.booking_time).toLocaleString()}</div>
        <div className="mb-2">Status: <span className="font-semibold">{booking.status}</span></div>
        <div className="flex flex-col gap-2 mt-4">
          {/* Tasker actions */}
          {isTasker && booking.status !== 'COMPLETED' && booking.status !== 'CANCELLED' && (
            <form
              action={async () => {
                'use server';
                await supabase
                  .from('bookings')
                  .update({ status: 'CANCELLED' })
                  .eq('id', booking.id);
              }}
            >
              <button type="submit" className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">Cancel Booking</button>
            </form>
          )}
          {/* Worker actions */}
          {isWorker && booking.status === 'PENDING_APPROVAL' && (
            <>
              <form
                action={async () => {
                  'use server';
                  await supabase
                    .from('bookings')
                    .update({ status: 'CONFIRMED' })
                    .eq('id', booking.id);
                }}
              >
                <button type="submit" className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700">Approve</button>
              </form>
              <form
                action={async () => {
                  'use server';
                  await supabase
                    .from('bookings')
                    .update({ status: 'CANCELLED' })
                    .eq('id', booking.id);
                }}
              >
                <button type="submit" className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700">Reject</button>
              </form>
            </>
          )}
          {isWorker && booking.status === 'CONFIRMED' && (
            <form
              action={async () => {
                'use server';
                await supabase
                  .from('bookings')
                  .update({ status: 'COMPLETED' })
                  .eq('id', booking.id);
              }}
            >
              <button type="submit" className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700">Mark as Completed</button>
            </form>
          )}
          {/* Review and payment actions will be added in next steps */}
        </div>
      </div>
    </div>
  );
} 