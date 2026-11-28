import type {ReactNode} from 'react';
import {X} from 'lucide-react';
import {Button} from '@/components/ui/button.tsx';
import {Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle} from '@/components/ui/dialog.tsx';
import {Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle} from '@/components/ui/drawer.tsx';
import {ModalFrame} from '@/components/ui/ModalFrame.tsx';
import {useIsMobile} from '@/components/rac-editor/lib/use-mobile.tsx';
import './ResilientHouseSetup.css';

interface HouseSetupModalProps {
  title: string;
  description: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

export function HouseSetupModal({title, description, onClose, children}: HouseSetupModalProps) {
  const isMobile = useIsMobile();
  const Header = isMobile ? DrawerHeader : DialogHeader;
  const Title = isMobile ? DrawerTitle : DialogTitle;
  const Description = isMobile ? DrawerDescription : DialogDescription;
  const frame = (
    <ModalFrame
      header={
        <Header className='resilient-setup__header'>
          <div>
            <Title>{title}</Title>
            <Description>{description}</Description>
          </div>
          <Button type='button' size='icon' variant='ghost' aria-label='Cancelar' onClick={onClose}>
            <X aria-hidden='true'/>
          </Button>
        </Header>
      }>
      {children}
    </ModalFrame>
  );
  const handleOpenChange = (open: boolean) => {if (!open) onClose();};

  if (isMobile) return (
    <Drawer open onOpenChange={handleOpenChange}>
      <DrawerContent className='resilient-setup-shell' data-vaul-no-drag>{frame}</DrawerContent>
    </Drawer>
  );

  return (
    <Dialog open onOpenChange={handleOpenChange}>
      <DialogContent className='resilient-setup-shell sm:max-w-4xl' hideCloseButton>{frame}</DialogContent>
    </Dialog>
  );
}
