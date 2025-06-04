import { notFound } from 'next/navigation';
import { supabase } from '../../../lib/supabase/client';

interface Params {
  params: { id: string };
}

export default async function WorkerProfilePage({ params }: Params) {
  const { id } = params;

  // Fetch worker profile
  const { data: worker, error } = await supabase
    .from('profiles')
    .select('id, full_name, workers_details(*), worker_skills(skill_id), reviews(rating)')
    .eq('id', id)
    .single();

  if (!worker || error) return notFound();

  // Fetch all skills for mapping
  const { data: allSkills } = await supabase.from('skills').select('*');
  const skills = allSkills || [];

  const ratings = worker.reviews?.map((r: any) => r.rating) || [];
  const avgRating = ratings.length ? (ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length).toFixed(1) : 'N/A';

  // Ensure workers_details is an object
  const workerDetails = Array.isArray(worker.workers_details)
    ? worker.workers_details[0]
    : worker.workers_details;

  return (
    <div className="max-w-2xl mx-auto py-10 px-4">
      <div className="bg-white p-6 rounded shadow">
        <h1 className="text-2xl font-bold mb-2">{worker.full_name}</h1>
        <div className="text-gray-600 mb-2">{workerDetails?.location_area}</div>
        <div className="mb-2">Bio: {workerDetails?.bio || 'No bio provided.'}</div>
        <div className="mb-2">
          <span className="font-semibold">Skills:</span>{' '}
          {worker.worker_skills?.map((ws: any) => {
            const skill = skills.find((s: any) => s.id === ws.skill_id);
            return skill ? skill.name : '';
          }).join(', ') || 'None'}
        </div>
        <div className="mb-4">Average Rating: {avgRating}</div>
        <a
          href={`/worker/${worker.id}/book`}
          className="inline-block px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
        >
          Book Worker
        </a>
      </div>
    </div>
  );
} 