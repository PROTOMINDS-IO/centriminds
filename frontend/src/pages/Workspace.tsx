// A project's workspace: the 3D waterfall fills the page, and two floating
// cards over it carry the chrome — the measurement on the left (back to the
// projects, name, condition, sources, machine) and the view on the right
// (3D or top, spectrum at one speed, auto-rotate, reset, display settings).
// Whatever the cards expand, the diagram fills the room left.
import { useEffect, useRef, type ReactNode } from 'react';
import { useParams } from 'react-router';

import AnalysisDock from '../components/AnalysisDock';
import ProjectNotFound from '../components/ProjectNotFound';
import { Loading } from '../components/ui/controls';
import ColourLegend from '../components/waterfall/ColourLegend';
import SlicePanel from '../components/waterfall/SlicePanel';
import Waterfall3D from '../components/waterfall/Waterfall3D';
import type { Insets } from '../components/waterfall/framing';
import { useHoverStore } from '../components/waterfall/hover';
import RangeNote from '../components/waterfall/RangeNote';
import FlatView from '../components/workspace/FlatView';
import ViewCard from '../components/workspace/ViewCard';
import { useCover, useViewInsets } from '../components/workspace/chrome';
import { useAnnotations, useUpdateProject } from '../hooks/queries';
import { useAnalysedProject } from '../hooks/useAnalysedProject';
import { usePageTitle } from '../hooks/usePageTitle';
import { useShownSpectra } from '../hooks/useShownSpectra';
import { useI18n } from '../i18n';
import { errorMessage } from '../lib/errorMessage';
import { measurementLine } from '../lib/measurement';
import { hasWebGL } from '../lib/webgl';
import { useUIStore } from '../store/uiStore';

export default function Workspace() {
  const i18n = useI18n();
  const { t } = i18n;
  const { id } = useParams();
  const projectId = Number(id);
  const { project, notFound, physics, isAnalyzing, analyzeError, reanalyse } =
    useAnalysedProject(projectId);
  const updateM = useUpdateProject();
  const annotationsQ = useAnnotations(projectId);
  const shown = useShownSpectra(projectId, annotationsQ.data);
  const { spectrogram, range } = shown;
  const insets = useViewInsets();
  const root = useRef<HTMLDivElement>(null);
  const cover = useCover(root);

  usePageTitle(project?.name);

  // View state (speed filter, markers, hidden sources, expanded cards)
  // belongs to one project; each opens with the user's view defaults.
  const resetForProject = useUIStore((s) => s.resetForProject);
  useEffect(() => {
    resetForProject();
    useHoverStore.getState().setHover(null);
  }, [projectId, resetForProject]);

  // Seed the 3D alarm/shutdown planes from the rating; still adjustable.
  const severity = physics?.severity;
  const setThresholds = useUIStore((s) => s.setThresholds);
  useEffect(() => {
    if (severity) setThresholds(severity.alarm_at, severity.shutdown_at);
  }, [severity, setThresholds]);

  if (notFound) return <ProjectNotFound />;

  const in3D = hasWebGL();
  const freqMax = project?.freq_max_hz ?? spectrogram?.freq_axis.at(-1) ?? 0;
  const rangeNote = (
    <RangeNote range={range} worthShowingUpTo={shown.worthShowingUpTo} freqMax={freqMax} />
  );

  // The cards come first in the page, so keyboard focus meets them before
  // the slice panel at the bottom; stacking is set by their z-index.
  return (
    <div ref={root} data-workspace className="relative h-full overflow-hidden">
      <AnalysisDock
        project={project}
        physics={physics}
        isAnalyzing={isAnalyzing}
        analyzeError={analyzeError}
        onReanalyze={reanalyse}
        onRename={(name) => updateM.mutateAsync({ id: projectId, body: { name } })}
      />
      {in3D && (
        <ViewCard
          projectId={projectId}
          freqRange={range}
          physics={physics}
          rpmMin={project?.rpm_min ?? 0}
          rpmMax={project?.rpm_max ?? 0}
          freqMin={project?.freq_min_hz ?? 0}
          freqMax={project?.freq_max_hz ?? 0}
        />
      )}
      {shown.isLoading && <Loading>{t('workspace.chrome.loading')}</Loading>}
      {shown.error != null && (
        <div className="grid h-full place-items-center p-6 text-center text-sm text-danger-text">
          <p>
            {t('workspace.chrome.loadFailed')} {errorMessage(shown.error, i18n)}
          </p>
        </div>
      )}
      {spectrogram && (
        <>
          {in3D ? (
            <>
              <Waterfall3D
                spectrogram={spectrogram}
                range={range}
                physics={physics}
                annotations={annotationsQ.data}
                insets={insets}
                cover={cover}
                title={project?.name}
                subtitle={project && measurementLine(project, i18n)}
              />
              <ColourLegend />
              <Notes insets={insets}>{rangeNote}</Notes>
            </>
          ) : (
            <FlatView
              spectrogram={spectrogram}
              physics={physics}
              freqMax={range?.max ?? freqMax}
              insets={insets}
            >
              {rangeNote}
            </FlatView>
          )}
          <SlicePanel spectrogram={spectrogram} range={range} inset={insets} />
        </>
      )}
    </div>
  );
}

/** What is said about the view in the bottom-left corner of its free part: the
 *  frequencies shown, and a reminder of the controls, which stays off phones
 *  (touch has its own habits). Gives way to the slice panel. */
function Notes({ insets, children }: { insets: Insets; children: ReactNode }) {
  const { t } = useI18n();
  const top = useUIStore((s) => s.viewMode) === 'top';
  const slice = useUIStore((s) => s.showSlice);
  if (slice) return null;
  return (
    <div
      className="pointer-events-none absolute bottom-2 space-y-0.5 text-[11px] text-ink-400 transition-[left,right] duration-250 ease-smooth"
      style={{ left: 12 + insets.left, right: 12 + insets.right }}
    >
      {children}
      <p className="hidden truncate md:block">
        {top ? t('workspace.hints.top') : t('workspace.hints.orbit')}
      </p>
    </div>
  );
}
