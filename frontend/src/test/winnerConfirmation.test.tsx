import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WinnerConfirmation, type WinnerOption } from '@/components/analytics/AnalyticsView';

const options: WinnerOption[] = [
  { id: '11', label: 'control' },
  { id: '12', label: 'treatment' },
];

describe('WinnerConfirmation', () => {
  it('gates rollout behind variant selection and typed confirmation', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<WinnerConfirmation options={options} onConfirm={onConfirm} />);

    const submit = screen.getByRole('button', { name: /roll out selected variant/i });
    expect(submit).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'treatment' }));
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText('Type ROLL OUT to confirm'), 'roll out');
    expect(submit).toBeEnabled();

    await user.click(submit);
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('12'));
  });

  it('does not accept an incorrect confirmation phrase', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<WinnerConfirmation options={options} onConfirm={onConfirm} />);

    await user.click(screen.getByRole('radio', { name: 'control' }));
    await user.type(screen.getByLabelText('Type ROLL OUT to confirm'), 'ROLLOUT');
    expect(screen.getByRole('button', { name: /roll out selected variant/i })).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('blocks rollout entirely in simulated mode', () => {
    render(
      <WinnerConfirmation
        options={options}
        onConfirm={vi.fn()}
        disabled
        reason="Simulated data must never trigger a live rollout."
      />,
    );

    expect(screen.getByText(/Simulated data must never trigger a live rollout/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /roll out selected variant/i })).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Type ROLL OUT to confirm')).not.toBeInTheDocument();
  });
});
