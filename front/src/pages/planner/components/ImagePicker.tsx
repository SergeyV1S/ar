import { Icon, IconButton } from "../../../shared/components/index.ts";
import { useImagePicker } from "../hooks/index.ts";

export type ImagePickerProps = {
  onPhoto: (photo: string) => void;
  label?: string;
  camera?: boolean;
  popover?: boolean;
  fullWidth?: boolean;
};

export const ImagePicker = (props: ImagePickerProps) => {
  const { label = "Добавить фото", camera = true, popover, fullWidth } = props;
  const { error, load, picker, pickerId } = useImagePicker(props);
  const actionClassName =
    fullWidth && !popover
      ? "btn file-btn min-h-11 min-w-0 flex-1 px-2 text-center whitespace-normal [&>svg]:shrink-0"
      : "btn file-btn";
  const actions = (
    <>
      <label className={actionClassName}>
        <Icon name='upload' />
        {label}
        <input type='file' accept='image/*' onChange={load} />
      </label>
      {camera && (
        <label className={actionClassName}>
          <Icon name='camera' />
          Камера
          <input type='file' accept='image/*' capture='environment' onChange={load} />
        </label>
      )}
    </>
  );
  return (
    <div className={popover ? "contents" : "flex flex-wrap gap-2 mt-1.5 mb-3"}>
      {popover ? (
        <>
          <IconButton icon='more' label='Источники плана' popoverTarget={pickerId} />
          <div className='image-picker-popover' popover='auto' ref={picker} id={pickerId}>
            {actions}
          </div>
        </>
      ) : actions}
      {error && (
        <p className='form-error basis-full' role='alert'>
          {error}
        </p>
      )}
    </div>
  );
};
