import type { Calendar } from "@budlearn/contracts";
import { CalendarPlus, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDay } from "@/lib/days";
import { Notes } from "./notes";
import { newTask } from "./task-fields";
import { TaskForm } from "./task-form";
import { TaskList } from "./task-list";

interface DayPanelProps {
  day: string;
  data: Calendar;
  onPlan: () => void;
}

/** Everything on one day. */
export function DayPanel({ day, data, onPlan }: DayPanelProps) {
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const tasks = data.tasks.filter(({ date }) => date === day);
  const schedules = data.schedules.filter(({ startDate, endDate }) => startDate <= day && endDate >= day);
  const target = schedules.find(({ id }) => id === addingTo);
  return (
    <section aria-label="Chosen day" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{formatDay(day, { weekday: "long", month: "long", day: "numeric" })}</h2>
        <Button variant="outline" size="sm" onClick={onPlan}>
          <CalendarPlus aria-hidden />
          Plan this day
        </Button>
      </div>
      {tasks.length > 0 && <TaskList tasks={tasks} schedules={data.schedules} editable />}
      {target ? (
        <TaskForm
          initial={newTask(day)}
          start={target.startDate}
          end={target.endDate}
          save={(task) => api.addTask(target.id, task)}
          onClose={() => setAddingTo(null)}
        />
      ) : (
        schedules.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {schedules.map(({ id, title }) => (
              <Button key={id} variant="ghost" size="sm" className="max-w-full" onClick={() => setAddingTo(id)}>
                <Plus aria-hidden />
                <span className="truncate">Add step to {title}</span>
              </Button>
            ))}
          </div>
        )
      )}
      <Notes day={day} notes={data.notes.filter(({ date }) => date === day)} />
    </section>
  );
}
