"use client";

import { use, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  patchEntityInSlice,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { ArrowLeft, Plus, Trash2, AlertCircle } from "lucide-react";
import { ProjectTask, TaskStatus } from "@/types/domain";

export default function ProjectTaskBoardPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = use(params);
  const { store, patchPayload } = useAppData();

  const project = store.projects.find((p) => p.id === projectId);
  const [tasks, setTasks] = useState<ProjectTask[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTasks = useCallback(async () => {
    if (!project?.id) return;
    try {
      const res = await apiFetch<{ tasks: ProjectTask[] }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/tasks`,
      );
      setTasks(res.tasks);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal memuat task board.");
    }
  }, [project?.id]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  if (!project) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center text-xs text-neutral-dark">
        Program kerja tidak ditemukan.
      </div>
    );
  }

  const columns: { key: TaskStatus; title: string; color: string; badge: string }[] = [
    { key: "To Do", title: "To Do", color: "border-blue-300 bg-blue-50/50", badge: "bg-blue-100 text-blue-900" },
    { key: "In Progress", title: "In Progress", color: "border-amber-300 bg-amber-50/50", badge: "bg-amber-100 text-amber-900" },
    { key: "Blocked", title: "Blocked", color: "border-red-300 bg-red-50/50", badge: "bg-red-100 text-red-900" },
    { key: "Done", title: "Done", color: "border-emerald-300 bg-emerald-50/50", badge: "bg-emerald-100 text-emerald-900" },
  ];

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setErrorMsg(null);
    const title = newTitle.trim();
    const description = newDesc.trim();
    const tempId = `temp-task-${Date.now()}`;
    const optimisticTask: ProjectTask = {
      id: tempId,
      project_id: project.id,
      title,
      description,
      status: "To Do",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const prevTasks = tasks;
    setTasks((curr) => [optimisticTask, ...curr]);
    patchPayload((prev) => ({
      ...prev,
      projectTasks: upsertEntityInSlice(prev.projectTasks, optimisticTask, "prepend"),
    }));
    setNewTitle("");
    setNewDesc("");
    setIsAdding(false);
    try {
      const res = await apiFetch<{ task: ProjectTask }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/tasks`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: { title, description, status: "To Do" },
        },
      );
      setTasks((curr) =>
        upsertEntityInSlice(removeEntityFromSlice(curr, tempId), res.task, "prepend"),
      );
      patchPayload((prev) => ({
        ...prev,
        projectTasks: upsertEntityInSlice(
          removeEntityFromSlice(prev.projectTasks, tempId),
          res.task,
          "prepend",
        ),
      }));
    } catch (err) {
      setTasks(prevTasks);
      patchPayload((prev) => ({
        ...prev,
        projectTasks: removeEntityFromSlice(prev.projectTasks, tempId),
      }));
      setErrorMsg(err instanceof Error ? err.message : "Gagal menambahkan tugas.");
    }
  };

  const handleMoveTask = async (taskId: string, targetStatus: TaskStatus) => {
    setErrorMsg(null);
    const prevTasks = tasks;
    setTasks((curr) => patchEntityInSlice(curr, taskId, { status: targetStatus }));
    patchPayload((prev) => ({
      ...prev,
      projectTasks: patchEntityInSlice(prev.projectTasks, taskId, { status: targetStatus }),
    }));
    try {
      const res = await apiFetch<{ task: ProjectTask }>(
        `/api/v1/projects/${encodeURIComponent(project.id)}/tasks/${encodeURIComponent(taskId)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { status: targetStatus },
        },
      );
      setTasks((curr) => upsertEntityInSlice(curr, res.task));
      patchPayload((prev) => ({
        ...prev,
        projectTasks: upsertEntityInSlice(prev.projectTasks, res.task),
      }));
    } catch (err) {
      setTasks(prevTasks);
      const original = prevTasks.find((t) => t.id === taskId);
      if (original) {
        patchPayload((prev) => ({
          ...prev,
          projectTasks: upsertEntityInSlice(prev.projectTasks, original),
        }));
      }
      setErrorMsg(err instanceof Error ? err.message : "Gagal memindahkan status tugas.");
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!window.confirm("Hapus tugas ini dari papan?")) return;
    setErrorMsg(null);
    const prevTasks = tasks;
    const removed = prevTasks.find((t) => t.id === taskId);
    setTasks((curr) => removeEntityFromSlice(curr, taskId));
    patchPayload((prev) => ({
      ...prev,
      projectTasks: removeEntityFromSlice(prev.projectTasks, taskId),
    }));
    try {
      await apiFetch(
        `/api/v1/projects/${encodeURIComponent(project.id)}/tasks/${encodeURIComponent(taskId)}`,
        { method: "DELETE", skipGlobalMutationEvent: true },
      );
    } catch (err) {
      setTasks(prevTasks);
      if (removed) {
        patchPayload((prev) => ({
          ...prev,
          projectTasks: upsertEntityInSlice(prev.projectTasks, removed),
        }));
      }
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus tugas.");
    }
  };

  const doneCount = tasks.filter((t) => t.status === "Done").length;
  const progressPercent = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-16">
      <Link
        href={`/workspace/projects/${project.id}`}
        className="inline-flex items-center gap-1.5 text-xs text-neutral-dark hover:text-brand-burgundy transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Kembali ke Overview {project.name}</span>
      </Link>

      <section className="p-6 sm:p-7 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_8px_28px_rgba(61,15,22,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-[#F8EFF1] border border-[#E8CFD4] text-brand-burgundy">
              4-Column Board
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
            Task Board &amp; Progres Proker: {project.name}
          </h1>
          <p className="text-xs text-neutral-dark leading-relaxed">
            Papan kerja kolaboratif tim tanpa individual PIC (akuntabilitas tim bersama).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsAdding(!isAdding)}
          className="min-h-[42px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-md transition-all flex items-center gap-1.5 shrink-0 self-start sm:self-center cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Tugas Baru</span>
        </button>
      </section>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="p-5 rounded-2xl bg-white border border-[#E2D7D0] border-t-[3px] border-t-[#5A1722] shadow-sm space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-wine-950">
            Tingkat Penyelesaian Tugas Tim:{" "}
            <strong className="text-brand-burgundy">{progressPercent}%</strong>
          </span>
          <span className="font-mono text-[#5C5350] text-[11px]">
            {doneCount} dari {tasks.length} Tugas Selesai
          </span>
        </div>
        <div className="w-full bg-[#EFE7E1] rounded-full h-2.5 overflow-hidden">
          <div
            className="bg-brand-burgundy h-2.5 rounded-full transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {isAdding && (
        <form
          onSubmit={handleCreateTask}
          className="p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-xl space-y-4 text-xs"
        >
          <h3 className="font-serif text-base font-bold text-wine-950">
            Buat Tugas Baru untuk Tim
          </h3>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Judul Tugas</label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Contoh: Finalisasi rundown seminar dan konfirmasi narasumber"
              className="w-full min-h-[42px] px-4 py-2.5 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-sm text-wine-950"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Deskripsi Tugas</label>
            <textarea
              rows={3}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Rincian teknis pekerjaan yang harus diselesaikan bersama..."
              className="w-full px-4 py-2.5 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="min-h-[40px] px-4 py-2 rounded-full border border-[#E2D7D0] text-xs font-semibold text-wine-950 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-md cursor-pointer"
            >
              Tambahkan ke Board (To Do)
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {columns.map((col) => {
          const colTasks = tasks.filter((t) => t.status === col.key);

          return (
            <div
              key={col.key}
              className={`p-4 rounded-3xl border flex flex-col space-y-3 ${col.color} min-h-[420px]`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-wine-950/10">
                <span className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full ${col.badge}`}>
                  {col.title}
                </span>
                <span className="font-mono text-xs font-bold text-wine-950">
                  {colTasks.length}
                </span>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto">
                {colTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-4 rounded-2xl bg-white border border-wine-950/10 shadow-sm hover:shadow-md transition-shadow space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <strong className="text-wine-950 font-medium block">{t.title}</strong>
                      <button
                        type="button"
                        onClick={() => void handleDeleteTask(t.id)}
                        className="text-[#6B6260] hover:text-rose-600 hover:bg-rose-50 transition-colors min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg shrink-0 cursor-pointer"
                        title="Hapus Tugas"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {t.description && (
                      <p className="text-neutral-dark text-[11px] leading-relaxed">
                        {t.description}
                      </p>
                    )}

                    <div className="pt-2 border-t border-[#EFE7E1] flex items-center justify-between text-[10px]">
                      <span className="font-mono text-[#5C5350]">Pindahkan:</span>
                      <select
                        value={t.status}
                        onChange={(e) => void handleMoveTask(t.id, e.target.value as TaskStatus)}
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#FAF6F3] border border-[#E2D7D0] text-wine-950 font-medium cursor-pointer"
                      >
                        <option value="To Do">To Do</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Blocked">Blocked</option>
                        <option value="Done">Done</option>
                      </select>
                    </div>
                  </div>
                ))}

                {colTasks.length === 0 && (
                  <div className="py-8 text-center text-xs text-[#6B6260]">Kosong</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
