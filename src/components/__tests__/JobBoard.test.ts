import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import JobBoard from '../JobBoard.svelte';

describe('JobBoard', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('renders companies with duplicate names without losing their links', () => {
    render(JobBoard, {
      isCompaniesView: true,
      companies: [
        { company_name: 'Example', company_url: 'https://first.example' },
        { company_name: 'Example', company_url: 'https://second.example' },
      ],
    });

    const links = screen.getAllByRole('link', { name: 'Example' });
    expect(links).toHaveLength(2);
    expect(links[0].getAttribute('href')).toBe('https://first.example');
    expect(links[1].getAttribute('href')).toBe('https://second.example');
  });

  function makeJobs(count: number) {
    return Array.from({ length: count }, (_, index) => ({
      company: 'Example',
      title: index === count - 1 ? 'Rare Specialist' : `Engineer ${index}`,
      location: 'Remote',
      link: `https://example.test/jobs/${index}`,
    }));
  }

  it('renders large job lists in batches while retaining the complete company count', async () => {
    const pending: (() => void)[] = [];
    vi.stubGlobal('scheduler', {
      yield: () => new Promise<void>((resolve) => pending.push(resolve)),
    });
    const { container } = render(JobBoard, { jobs: makeJobs(120) });

    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(50));
    expect(screen.getByText('(120)')).toBeTruthy();
    expect(screen.getByText('Preparing 50 of 120 jobs...')).toBeTruthy();
    pending.shift()?.();
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(100));
    pending.shift()?.();
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(120));
    expect(screen.getByText('Rare Specialist')).toBeTruthy();
    expect(screen.queryByText(/Preparing .* jobs/)).toBeNull();
  });

  it('searches all jobs and cancels stale batches when filters change', async () => {
    const pending: (() => void)[] = [];
    vi.stubGlobal('scheduler', {
      yield: () => new Promise<void>((resolve) => pending.push(resolve)),
    });
    const { container } = render(JobBoard, { jobs: makeJobs(120) });
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(50));

    await fireEvent.input(screen.getByPlaceholderText('Search title(s)'), {
      target: { value: 'Rare Specialist' },
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(1));
    expect(screen.getByText('Rare Specialist')).toBeTruthy();
    pending.shift()?.();
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(1));
  });

  it('uses the timer fallback to finish rendering when the scheduler is unavailable', async () => {
    vi.stubGlobal('scheduler', undefined);
    const { container } = render(JobBoard, { jobs: makeJobs(60) });
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(60));
    expect(screen.getByText('Rare Specialist')).toBeTruthy();
  });

  it('lets other queued tasks run between scheduler continuations', async () => {
    vi.stubGlobal('scheduler', { yield: () => Promise.resolve() });
    const otherTask = new Promise<void>((resolve) => setTimeout(resolve, 0));
    const { container } = render(JobBoard, { jobs: makeJobs(120) });
    await otherTask;
    expect(container.querySelectorAll('.job-row')).toHaveLength(50);
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(120));
  });

  it('cancels stale batches when job data changes', async () => {
    const pending: (() => void)[] = [];
    vi.stubGlobal('scheduler', {
      yield: () => new Promise<void>((resolve) => pending.push(resolve)),
    });
    const { container, rerender } = render(JobBoard, { jobs: makeJobs(120) });
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(50));
    await rerender({ jobs: [{ ...makeJobs(1)[0], title: 'Updated Role' }] });
    await waitFor(() => expect(screen.getByText('Updated Role')).toBeTruthy());
    pending.shift()?.();
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(1));
  });

  it('stops scheduled work after unmounting', async () => {
    let release = () => {};
    const yieldWork = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    vi.stubGlobal('scheduler', { yield: yieldWork });
    const { container, unmount } = render(JobBoard, { jobs: makeJobs(120) });
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(50));
    unmount();
    release();
    await Promise.resolve();
    await Promise.resolve();
    expect(yieldWork).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('.job-row')).toHaveLength(0);
  });

  it('reports a scheduling failure and lets users display all results', async () => {
    const error = new Error('Scheduling failed');
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('scheduler', { yield: () => Promise.reject(error) });
    const { container } = render(JobBoard, { jobs: makeJobs(60) });
    await screen.findByText('Unable to display all jobs.');
    expect(logError).toHaveBeenCalledWith('Unable to render remaining jobs:', error);
    await fireEvent.click(screen.getByRole('button', { name: 'Show all jobs' }));
    await waitFor(() => expect(container.querySelectorAll('.job-row')).toHaveLength(60));
  });
});
