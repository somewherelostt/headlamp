/*
 * Copyright 2025 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import '../../i18n/config';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PortForwardStartDialog, { PortForwardStartDialogProps } from './PortForwardStartDialog';

const INVALID_PORT = 'Please enter a valid port number (1-65535).';
const DOCKER_RANGE = 'Docker Desktop requires ports in range 30000-32000.';

function renderDialog(props: Partial<PortForwardStartDialogProps> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  const allProps: PortForwardStartDialogProps = {
    open: true,
    podName: 'my-pod',
    namespace: 'default',
    containerPort: 80,
    onConfirm,
    onCancel,
    ...props,
  };
  const result = render(<PortForwardStartDialog {...allProps} />);
  return { ...result, onConfirm, onCancel, allProps };
}

function portInput() {
  return screen.getByRole('textbox', { name: 'Local Port' });
}

function typePort(value: string) {
  fireEvent.change(portInput(), { target: { value } });
}

function clickStart() {
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
}

describe('PortForwardStartDialog', () => {
  it('renders nothing when closed', () => {
    renderDialog({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the target pod, namespace and container port', () => {
    renderDialog({ containerPort: '8443' });
    const dialog = screen.getByRole('dialog', { name: 'Start Port Forward' });
    expect(dialog).toHaveTextContent('Target: my-pod (default)');
    expect(dialog).toHaveTextContent('Container Port: 8443');
    expect(portInput()).toHaveValue('');
    expect(screen.getByText('Leave empty to auto-assign an available port.')).toBeInTheDocument();
  });

  it('prefills the local port from defaultPort', () => {
    renderDialog({ defaultPort: '9090' });
    expect(portInput()).toHaveValue('9090');
  });

  it('confirms with undefined when the port is empty or only whitespace', () => {
    const { onConfirm } = renderDialog();
    clickStart();
    expect(onConfirm).toHaveBeenLastCalledWith(undefined);

    typePort('   ');
    clickStart();
    expect(onConfirm).toHaveBeenLastCalledWith(undefined);
    expect(onConfirm).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['8080', '8080'],
    [' 8080 ', '8080'],
    ['08080', '8080'],
    ['1', '1'],
    ['65535', '65535'],
  ])('confirms %j as port %j', (input, expected) => {
    const { onConfirm } = renderDialog();
    typePort(input);
    clickStart();
    expect(onConfirm).toHaveBeenCalledWith(expected);
    expect(screen.queryByText(INVALID_PORT)).not.toBeInTheDocument();
  });

  it.each(['0', '65536', '-1', '80.5', 'abc'])(
    'rejects %j with an error and does not confirm',
    input => {
      const { onConfirm } = renderDialog();
      typePort(input);
      clickStart();
      expect(onConfirm).not.toHaveBeenCalled();
      expect(screen.getByText(INVALID_PORT)).toBeInTheDocument();
      expect(portInput()).toHaveAttribute('aria-invalid', 'true');
    }
  );

  it('clears the error once a valid port is confirmed', () => {
    const { onConfirm } = renderDialog();
    typePort('70000');
    clickStart();
    expect(screen.getByText(INVALID_PORT)).toBeInTheDocument();

    typePort('8080');
    clickStart();
    expect(onConfirm).toHaveBeenCalledWith('8080');
    expect(screen.queryByText(INVALID_PORT)).not.toBeInTheDocument();
    expect(portInput()).toHaveAttribute('aria-invalid', 'false');
  });

  it('confirms when Enter is pressed in the port field', () => {
    const { onConfirm } = renderDialog();
    typePort('3000');
    fireEvent.keyDown(portInput(), { key: 'Enter' });
    expect(onConfirm).toHaveBeenCalledWith('3000');
  });

  it('does not confirm on other keys', () => {
    const { onConfirm } = renderDialog();
    typePort('3000');
    fireEvent.keyDown(portInput(), { key: 'a' });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('calls onCancel from the Cancel button and from Escape', () => {
    const { onCancel, onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('resets the typed port and the error when reopened', () => {
    const { rerender, allProps } = renderDialog({ defaultPort: '9090' });
    typePort('99999');
    clickStart();
    expect(screen.getByText(INVALID_PORT)).toBeInTheDocument();

    rerender(<PortForwardStartDialog {...allProps} open={false} />);
    rerender(<PortForwardStartDialog {...allProps} open />);
    expect(portInput()).toHaveValue('9090');
    expect(screen.queryByText(INVALID_PORT)).not.toBeInTheDocument();
  });

  describe('on Docker Desktop', () => {
    it('shows the Docker Desktop hint and placeholder', () => {
      renderDialog({ isDockerDesktop: true });
      expect(
        screen.getByText('Leave empty to auto-assign from range 30000-32000.')
      ).toBeInTheDocument();
      expect(portInput()).toHaveAttribute('placeholder', 'e.g. 30080');
    });

    it.each(['30000', '30080', '32000'])('accepts %j', input => {
      const { onConfirm } = renderDialog({ isDockerDesktop: true });
      typePort(input);
      clickStart();
      expect(onConfirm).toHaveBeenCalledWith(input);
    });

    it.each(['8080', '29999', '32001'])('rejects %j as outside the Docker range', input => {
      const { onConfirm } = renderDialog({ isDockerDesktop: true });
      typePort(input);
      clickStart();
      expect(onConfirm).not.toHaveBeenCalled();
      expect(screen.getByText(DOCKER_RANGE)).toBeInTheDocument();
    });

    it('still reports a non-numeric port as invalid', () => {
      renderDialog({ isDockerDesktop: true });
      typePort('abc');
      clickStart();
      expect(screen.getByText(INVALID_PORT)).toBeInTheDocument();
      expect(screen.queryByText(DOCKER_RANGE)).not.toBeInTheDocument();
    });

    it('still lets an empty port be auto-assigned', () => {
      const { onConfirm } = renderDialog({ isDockerDesktop: true });
      clickStart();
      expect(onConfirm).toHaveBeenCalledWith(undefined);
    });
  });
});
