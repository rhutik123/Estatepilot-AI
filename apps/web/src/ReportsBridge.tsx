import { useEffect, useRef } from "react";
import { createApp, h, reactive, type App } from "vue";
import ReportsVue from "./vue/Reports.vue";

export type ReportsProps = {
  owner: string;
  project: string;
  stage: string;
  admin: boolean;
  monthly: boolean;
  revision: number;
};

/**
 * Mounts the Vue 3 Reports component inside a React-free DOM container.
 * Props are mirrored onto a reactive object so tab/filter changes update
 * Vue in place without tearing down the mounted application.
 */
export default function ReportsBridge(props: ReportsProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<ReportsProps | null>(null);
  const appRef = useRef<App | null>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const state = reactive<ReportsProps>({ ...props });
    stateRef.current = state;
    const app = createApp({
      render: () => h(ReportsVue, state),
    });
    appRef.current = app;
    app.mount(el);
    return () => {
      app.unmount();
      appRef.current = null;
      stateRef.current = null;
    };
    // Mount once per lifecycle; reactive updates happen in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;
    state.owner = props.owner;
    state.project = props.project;
    state.stage = props.stage;
    state.admin = props.admin;
    state.monthly = props.monthly;
    state.revision = props.revision;
  }, [
    props.owner,
    props.project,
    props.stage,
    props.admin,
    props.monthly,
    props.revision,
  ]);

  return <div ref={hostRef} data-vue-island="reports" />;
}
