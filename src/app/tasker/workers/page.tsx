"use client";
import React, { useEffect, useState } from 'react';
import { supabase } from '../../../lib/supabase/client';

// Types for fetched data
interface Category {
  id: number;
  name: string;
}
interface Skill {
  id: number;
  name: string;
  category_id: number;
}
interface WorkerSkill {
  skill_id: number;
}
interface WorkerDetails {
  location_area: string;
  bio?: string;
  base_rate?: number;
}
interface Review {
  rating: number;
}
interface Worker {
  id: string;
  full_name: string;
  user_type: string;
  email: string;
  workers_details: WorkerDetails;
  worker_skills: WorkerSkill[];
  reviews: Review[];
}

export default function WorkerSearchPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [filters, setFilters] = useState({
    category: '',
    skill: '',
    location: '',
    minRating: '',
    search: '',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Fetch categories and skills for filters
    const fetchFilters = async () => {
      const { data: catData } = await supabase.from('categories').select('*');
      setCategories(catData || []);
      const { data: skillData } = await supabase.from('skills').select('*');
      setSkills(skillData || []);
    };
    fetchFilters();
  }, []);

  useEffect(() => {
    // Fetch workers with filters
    const fetchWorkers = async () => {
      setLoading(true);
      let query = supabase
        .from('profiles')
        .select('id, full_name, user_type, email, workers_details(*), worker_skills(skill_id), reviews(rating)')
        .eq('user_type', 'WORKER');

      if (filters.location) {
        query = query.contains('workers_details', { location_area: filters.location });
      }
      if (filters.minRating) {
        // We'll filter ratings after fetching, as Supabase can't aggregate in this query
      }
      if (filters.skill) {
        query = query.contains('worker_skills', [{ skill_id: Number(filters.skill) }]);
      }
      if (filters.search) {
        // We'll filter by name/skill after fetching
      }

      const { data, error } = await query;
      let filtered = (data || []).map((w: any) => ({
        ...w,
        // If workers_details is an array, take the first element (should be an object)
        workers_details: Array.isArray(w.workers_details) ? w.workers_details[0] : w.workers_details,
      })) as Worker[];

      // Filter by minRating
      if (filters.minRating) {
        filtered = filtered.filter((w) => {
          const ratings = w.reviews?.map((r) => r.rating) || [];
          const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 0;
          return avg >= Number(filters.minRating);
        });
      }
      // Filter by search (name or skill)
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        filtered = filtered.filter((w) =>
          w.full_name.toLowerCase().includes(searchLower) ||
          (w.workers_details?.bio?.toLowerCase().includes(searchLower) ?? false)
        );
      }
      setWorkers(filtered);
      setLoading(false);
    };
    fetchWorkers();
  }, [filters]);

  // Unique locations for filter
  const locations = Array.from(new Set(workers.map((w) => w.workers_details?.location_area).filter(Boolean)));

  return (
    <div className="max-w-5xl mx-auto py-10 px-4">
      <h1 className="text-3xl font-bold mb-6">Find a Worker</h1>
      <div className="bg-white p-4 rounded shadow mb-6 flex flex-wrap gap-4 items-end">
        <div>
          <label className="block text-xs font-medium">Category</label>
          <select
            value={filters.category}
            onChange={e => setFilters(f => ({ ...f, category: e.target.value, skill: '' }))}
            className="border rounded px-2 py-1"
          >
            <option value="">All</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium">Skill</label>
          <select
            value={filters.skill}
            onChange={e => setFilters(f => ({ ...f, skill: e.target.value }))}
            className="border rounded px-2 py-1"
          >
            <option value="">All</option>
            {skills
              .filter((s) => !filters.category || s.category_id === Number(filters.category))
              .map((skill) => (
                <option key={skill.id} value={skill.id}>{skill.name}</option>
              ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium">Location</label>
          <select
            value={filters.location}
            onChange={e => setFilters(f => ({ ...f, location: e.target.value }))}
            className="border rounded px-2 py-1"
          >
            <option value="">All</option>
            {locations.map((loc: string) => (
              <option key={loc} value={loc}>{loc}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium">Min Rating</label>
          <input
            type="number"
            min={1}
            max={5}
            value={filters.minRating}
            onChange={e => setFilters(f => ({ ...f, minRating: e.target.value }))}
            className="border rounded px-2 py-1 w-16"
          />
        </div>
        <div className="flex-1">
          <label className="block text-xs font-medium">Search</label>
          <input
            type="text"
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
            placeholder="Name, skill, bio..."
            className="border rounded px-2 py-1 w-full"
          />
        </div>
      </div>
      {loading ? (
        <div>Loading workers...</div>
      ) : (
        <div className="grid gap-4">
          {workers.length === 0 && <div>No workers found.</div>}
          {workers.map((worker) => {
            const ratings = worker.reviews?.map((r) => r.rating) || [];
            const avgRating = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : 'N/A';
            return (
              <div key={worker.id} className="bg-white p-4 rounded shadow flex flex-col md:flex-row md:items-center md:justify-between">
                <div>
                  <div className="font-bold text-lg">{worker.full_name}</div>
                  <div className="text-sm text-gray-600">{worker.workers_details?.location_area}</div>
                  <div className="text-sm text-gray-600">Skills: {worker.worker_skills?.map((ws) => {
                    const skill = skills.find((s) => s.id === ws.skill_id);
                    return skill ? skill.name : '';
                  }).join(', ')}</div>
                  <div className="text-sm text-gray-600">Rating: {avgRating}</div>
                </div>
                <div className="mt-4 md:mt-0">
                  <a
                    href={`/worker/${worker.id}`}
                    className="inline-block px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
                  >
                    View Profile
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
} 